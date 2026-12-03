(function(root){
    'use strict';
    const expected=value=>({id:value.id,version:value.version});
    const empty=()=>({version:1,verified:{},legacy:{}});
    class NetworkRecovery {
        constructor(store,request){
            this.store=store;this.request=request;this.dirtyKey='notchat:history-dirty:'+store.owner;
            this.dirty=localStorage.getItem(this.dirtyKey)==='yes';this.epoch=0;this.retryAt=0;
        }
        markChanged(){this.dirty=true;this.epoch++;localStorage.setItem(this.dirtyKey,'yes');}
        clearDirty(epoch){if(epoch===this.epoch){this.dirty=false;localStorage.removeItem(this.dirtyKey);}this.error=null;}
        async descriptor(){return this.request('encryption/recovery');}
        async latest(){await this.store.apply(await this.request('state'),true);}
        capture(){
            const state=empty();
            for(const room of this.store.rawState.rooms){
                if(room.kind!=='personal'||room.restored)continue;
                const verified=this.store.savedEncryptionDirectory(room.id)?.verified||[];
                if(verified.length)state.verified[room.id]=verified.map(({id,account})=>({id,account}));
                const key=this.store.secrets.get(room.id);if(key)state.legacy[room.id]=key;
            }
            return state;
        }
        merge(before,after){
            const merged=structuredClone(before);
            for(const [room,keys] of Object.entries(after.verified)){
                const values=new Map((merged.verified[room]||[]).map(key=>[key.id,key]));
                for(const key of keys){
                    if(values.has(key.id)&&values.get(key.id).account!==key.account)throw new Error('Владельцы отпечатков истории не совпадают');
                    values.set(key.id,key);
                }
                merged.verified[room]=[...values.values()].sort((a,b)=>a.id.localeCompare(b.id));
            }
            for(const [room,key] of Object.entries(after.legacy)){
                if(merged.legacy[room]&&merged.legacy[room]!==key)throw new Error('Для чата сохранены разные секретные ключи. Сначала проверьте их');
                merged.legacy[room]=key;
            }
            return merged;
        }
        install(state){
            const rooms=new Map(this.store.rawState.rooms.filter(room=>room.kind==='personal'&&!room.restored).map(room=>[room.id,room]));
            // Check all conflicts before touching this device's existing keys.
            for(const [id,key] of Object.entries(state.legacy)){
                const local=this.store.secrets.get(id);
                if(rooms.has(id)&&local&&local!==key)throw new Error('На устройстве другой секретный ключ. Сначала проверьте ключ этого чата');
            }
            for(const [id,keys] of Object.entries(state.verified)){
                const room=rooms.get(id);if(!room)continue;
                if(keys.some(key=>![this.store.owner,room.peer?.id].includes(key.account)))throw new Error('Отпечатки истории не соответствуют участникам чата');
            }
            for(const [id,key] of Object.entries(state.legacy))if(rooms.has(id))this.store.secrets.set(id,key);
            for(const [id,keys] of Object.entries(state.verified))if(rooms.has(id)){
                const saved=this.store.savedEncryptionDirectory(id)||{};
                const verified=this.merge({version:1,verified:{[id]:saved.verified||[]},legacy:{}},{version:1,verified:{[id]:keys},legacy:{}}).verified[id];
                localStorage.setItem(this.store.encryptionDirectoryKey(id),JSON.stringify({...saved,verified}));
            }
        }
        async withOwnDevice(state){
            const device=await this.store.secrets.readDevice();
            if(!device)throw new Error('Зарегистрируйте это устройство');
            const own=empty();
            for(const room of this.store.rawState.rooms)if(room.kind==='personal'&&!room.restored&&room.messages.some(message=>message.sealed?.version===2))
                own.verified[room.id]=[{id:device.id,account:this.store.owner}];
            return this.merge(state,own);
        }
        messages(){
            return this.store.rawState.rooms.filter(room=>room.kind==='personal'&&!room.restored).flatMap(room=>room.messages
                .filter(message=>message.sealed&&(!message.deleted||message.author===this.store.owner)).map(message=>({room,message})));
        }
        async verifyHistory(progress=()=>{}){
            const messages=this.messages(),device=await this.store.secrets.readDevice();let done=0;
            for(const {room,message} of messages){
                progress('Проверяем историю: '+(++done)+' из '+messages.length);
                try{
                    const sealed=message.sealed;
                    if(sealed.version===2 && !(message.author===this.store.owner&&sealed.sender?.id===device?.id) &&
                        !this.store.secrets.verifiedDevices(room.id).some(key=>key.id===sealed.sender?.id&&key.account===message.author))
                        throw new Error('сначала сверьте ключи устройств в профиле чата');
                    if(sealed.version!==undefined&&sealed.version!==2)throw new Error('неизвестный формат шифрования');
                    const opened=await this.store.secrets.openMessage(room.id,message.id,sealed);
                    if(message.file){
                        const blob=await this.request('files/'+encodeURIComponent(message.file.id));
                        const bytes=new Uint8Array(await this.store.secrets.decrypt(room.id,message.id,'attachment',sealed.fileIv,await blob.arrayBuffer(),sealed));
                        try{if(!opened.file||bytes.length!==opened.file.size)throw new Error('размер вложения не совпадает');}finally{bytes.fill(0);}
                    }
                }catch(error){throw new Error('История «'+room.title+'» не сохранена: '+error.message);}
            }
        }
        async saveState(record){
            for(let attempt=0;attempt<3;attempt++){
                const descriptor=await this.descriptor();
                if(!descriptor||descriptor.id!==record.descriptor.id)throw new Error('Восстановление изменено на другом устройстве');
                const cloud=await this.store.secrets.openRecoveryState(record,descriptor);
                const state=await this.withOwnDevice(this.merge(cloud,this.capture()));
                const sealed=await this.store.secrets.sealRecoveryState({...record,descriptor},state);
                try{
                    record.descriptor=await this.request('encryption/recovery',{action:'state',expected:expected(descriptor),salt:descriptor.salt,stateIv:sealed.stateIv,stateData:sealed.stateData});
                    record.state=state;await this.store.secrets.rememberRecovery(record);return record;
                }catch(error){if(error.status!==409||attempt===2)throw error;}
            }
        }
        async finish(record,progress){
            await this.latest();await this.verifyHistory(progress);
            let batch=[];
            const send=async()=>{await this.request('encryption/recovery',{action:'wrap',id:record.descriptor.id,entries:batch});batch=[];};
            const messages=this.messages();let done=0;
            for(const {room,message} of messages){
                if(message.sealed.version!==2||message.sealed.recipients.some(entry=>entry.id===record.descriptor.id&&entry.recovery===this.store.owner))continue;
                const entry=await this.store.secrets.recoveryRecipient(room.id,message.id,message.sealed,record.descriptor);
                batch.push({roomId:room.id,messageId:message.id,hash:await this.store.secrets.sealedHash(message.sealed),entry});
                progress('Сохраняем ключи сообщений: '+(++done));
                if(batch.length===50)await send();
            }
            if(batch.length)await send();
            record=await this.saveState(record);
            record.descriptor=await this.request('encryption/recovery',{action:'finish',expected:expected(record.descriptor)});
            await this.store.secrets.rememberRecovery(record);await this.latest();return record;
        }
        async enable(password,progress=()=>{}){
            const epoch=this.epoch;
            if(await this.descriptor())throw new Error('Восстановление уже настроено. Введите существующий пароль истории');
            await this.store.registerEncryptionDevice();await this.latest();await this.verifyHistory(progress);
            progress('Защищаем ключ истории…');
            const record=await this.store.secrets.prepareRecovery(password,await this.withOwnDevice(this.capture()));
            await this.store.secrets.rememberRecovery(record);
            record.descriptor=await this.request('encryption/recovery',{action:'create',expected:null,descriptor:record.descriptor});
            await this.store.secrets.rememberRecovery(record);
            await this.finish(record,progress);this.clearDirty(epoch);
        }
        async unlock(password,progress=()=>{}){
            const epoch=this.epoch,descriptor=await this.descriptor();
            if(!descriptor)throw new Error('Восстановление не настроено');
            progress('Открываем ключ истории…');
            const record=await this.store.secrets.openRecovery(descriptor,password);
            await this.store.registerEncryptionDevice();await this.latest();this.install(record.state);
            await this.store.secrets.rememberRecovery(record);await this.store.refreshView();
            await this.finish(record,progress);this.clearDirty(epoch);
        }
        async sync(){
            const epoch=this.epoch,descriptor=await this.descriptor();
            if(!descriptor){this.clearDirty(epoch);return;}
            const record=await this.store.secrets.recoveryRecord(descriptor.id);
            if(!record)throw new Error('Откройте историю паролем, чтобы сохранить новые ключи');
            await this.saveState({...record});this.clearDirty(epoch);
        }
        async syncIfDirty(){
            if(!this.dirty||this.busy||this.store.offline||Date.now()<this.retryAt)return;
            if(this.syncTask)return this.syncTask;
            this.syncTask=this.sync().catch(error=>{this.error=error.message;this.retryAt=Date.now()+30000;}).finally(()=>{this.syncTask=null;});
            return this.syncTask;
        }
        async changePassword(current,next){
            const descriptor=await this.descriptor();if(!descriptor)throw new Error('Восстановление не настроено');
            let record=await this.store.secrets.openRecovery(descriptor,current);
            record=await this.saveState(record);
            record=await this.store.secrets.rekeyRecovery(record.descriptor,current,next);
            record.descriptor=await this.request('encryption/recovery',{action:'password',expected:expected(record.descriptor),descriptor:record.descriptor});
            await this.store.secrets.rememberRecovery(record);await this.latest();
        }
        async disable(password){
            const descriptor=await this.descriptor();if(!descriptor)throw new Error('Восстановление уже отключено');
            await this.store.secrets.openRecovery(descriptor,password);
            await this.request('encryption/recovery',{action:'disable',expected:expected(descriptor)});
            this.clearDirty(this.epoch);await this.latest();
        }
    }
    root.NotChatLocal.NetworkRecovery=NetworkRecovery;
})(globalThis);
