/* Variable-height message window. Keeps the entire history reachable by scrolling. */
(function(root){
    'use strict';
    class MessageTimeline {
        constructor(container) {
            this.container=container;this.items=[];this.heights=new Map();this.nodes=new Map();this.offsets=[0];this.frame=0;
            this.top=document.createElement('div');this.bottom=document.createElement('div');
            for(const spacer of [this.top,this.bottom]){spacer.className='history-spacer';spacer.setAttribute('aria-hidden','true');}
            container.replaceChildren(this.top,this.bottom);
            this.stickToBottom=true;
            container.addEventListener('scroll',()=>{this.stickToBottom=this.atBottom();this.schedule();},{passive:true});
            this.observer=new ResizeObserver(entries=>{
                if(entries.some(entry=>entry.target===container&&Math.abs(container.clientWidth-this.width)>1)){
                    const anchor=this.anchor(),stick=this.stickToBottom;this.width=container.clientWidth;this.heights.clear();this.estimateItems();this.rebuild();this.paint(anchor,stick);
                }else this.schedule();
            });
            this.width=container.clientWidth;this.observer.observe(container);
        }
        padding(){return parseFloat(getComputedStyle(this.container).paddingTop)||0;}
        atBottom(){
            const c = this.container;
            // Allow for pixel rounding without snapping small upward gestures back down.
            return c.scrollHeight - c.scrollTop - c.clientHeight <= 2;
        }
        indexAt(y){
            let low=0,high=this.items.length;
            while(low<high){const mid=(low+high)>>1;if(this.offsets[mid+1]<=y)low=mid+1;else high=mid;}
            return Math.min(low,Math.max(0,this.items.length-1));
        }
        anchor(){
            if(!this.items.length)return null;
            const y = this.container.scrollTop - this.padding();
            const index = this.indexAt(Math.max(0, y));
            return{id:this.items[index].id,offset:y-this.offsets[index]};
        }
        rebuild(){
            this.offsets=[0];
            // Estimate once per geometry change, never read computed styles per message.
            for(const item of this.items)this.offsets.push(this.offsets.at(-1)+(this.heights.get(item.id)||item.estimated));
        }
        estimateItems(){
            // Geometry reads are hoisted outside the history loop.
            const size=parseFloat(getComputedStyle(this.container).getPropertyValue('--text-size'))||15;
            const width=Math.max(100,Math.min(560,(this.container.clientWidth-80)*.78)-32),columns=Math.max(10,Math.floor(width/(size*.52)));
            for(const item of this.items){
                const m=item.message,lines=m.text.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/columns)),0);
                item.estimated=(item.day?48:0)+(m.system?48:Math.max(64,lines*size*1.55+46)+(m.file?300:0)+(m.replyTo?52:0));
            }
        }
        set(items,render,options={}){
            this.emptyContent?.remove();this.emptyContent=null;
            const anchor = this.anchor();
            const stick = options.reset || this.stickToBottom;
            const geometry=this.container.clientWidth+'|'+getComputedStyle(this.container).getPropertyValue('--text-size')+'|'+(options.geometry||'');
            if(geometry!==this.geometry){this.geometry=geometry;this.heights.clear();}
            this.items=items;this.render=render;this.estimateItems();
            this.rebuild();
            this.container.setAttribute('aria-label','Сообщения · всего '+items.length);
            this.paint(options.reset?null:anchor,stick);
        }
        schedule(){
            if(this.closed||this.frame)return;
            this.frame=requestAnimationFrame(()=>{this.frame=0;this.paint(this.anchor(),this.stickToBottom);});
        }
        dispose(){
            this.closed=true;this.observer.disconnect();cancelAnimationFrame(this.frame);this.frame=0;this.onPosition=null;
        }
        paint(anchor,stick=false){
            if(!this.render)return;
            const c=this.container,padding=this.padding();
            const anchorIndex=anchor?this.items.findIndex(item=>item.id===anchor.id):-1;
            let y=stick?Math.max(0,this.offsets.at(-1)-c.clientHeight+padding*2):anchorIndex>=0?this.offsets[anchorIndex]+anchor.offset+padding:c.scrollTop;
            const first=this.items.length?this.indexAt(Math.max(0,y-padding-700)):0;
            const last=this.items.length?Math.min(this.items.length,this.indexAt(y+c.clientHeight+700)+1):0;
            const keep=new Set();let cursor=this.top.nextSibling;
            for(let index=first;index<last;index++){
                const item=this.items[index];keep.add(item.id);
                let node=this.nodes.get(item.id);
                if(!node){node=document.createElement('div');node.className='history-entry';node.dataset.entryId=item.id;this.nodes.set(item.id,node);this.observer.observe(node);}
                const stamp=this.render(item,index,true);
                if(node.stamp!==stamp){node.innerHTML=this.render(item,index,false);node.stamp=stamp;}
                if(node!==cursor)c.insertBefore(node,cursor||this.bottom);
                cursor=node.nextSibling;
            }
            for(const [id,node]of this.nodes)if(!keep.has(id)){
                if(node.contains(document.activeElement))c.focus({preventScroll:true});
                this.observer.unobserve(node);node.remove();this.nodes.delete(id);
            }
            let changed=false;
            for(const [id,node]of this.nodes){const height=node.getBoundingClientRect().height;if(height>0&&Math.abs((this.heights.get(id)||0)-height)>.5){this.heights.set(id,height);changed=true;}}
            if(changed)this.rebuild();
            this.top.style.height=this.offsets[first]+'px';
            this.bottom.style.height=(this.offsets.at(-1)-this.offsets[last])+'px';
            if(stick)c.scrollTop=c.scrollHeight;
            else if(anchorIndex>=0)c.scrollTop=this.offsets[anchorIndex]+anchor.offset+padding;
            // Loading a photo or changing text can move the range beyond its overscan.
            const current=this.indexAt(Math.max(0,c.scrollTop-padding));
            if(this.items.length&&(current<first||current>=last))this.schedule();
            this.stickToBottom=this.atBottom();this.onPosition?.({atBottom:this.stickToBottom,total:this.items.length});
        }
        scrollTo(id){
            const index=this.items.findIndex(item=>item.id===id);if(index<0)return null;
            this.paint({id,offset:-this.container.clientHeight/2+(this.heights.get(id)||this.items[index].estimated)/2});
            return this.nodes.get(id)?.querySelector('[data-message-id]')||null;
        }
        empty(html){
            this.items=[];this.render=null;this.offsets=[0];
            for(const node of this.nodes.values())this.observer.unobserve(node);
            this.nodes.clear();this.top.style.height='0px';this.bottom.style.height='0px';
            this.emptyContent=document.createElement('div');this.emptyContent.innerHTML=html;
            this.container.replaceChildren(this.top,this.emptyContent,this.bottom);
            this.stickToBottom=true;
            this.onPosition?.({atBottom:true,total:0});
        }
    }
    root.NotChatLocal.MessageTimeline=MessageTimeline;
})(globalThis);
