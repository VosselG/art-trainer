const assert=require('assert');
const {create}=require('../js/storage-adapter');
function store(seed={}){const m=new Map(Object.entries(seed));return{get length(){return m.size;},key:i=>Array.from(m.keys())[i]??null,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear(),_map:m};}
{
 const host={};Object.defineProperty(host,'localStorage',{get(){throw new Error('denied')}});const s=create(host);assert.equal(s.getItem('x'),null);s.setItem('x','memory');assert.equal(s.getItem('x'),'memory');assert.equal(s.state().status,'session-only');
}
{
 const native=store({a:'old'});native.setItem=()=>{throw new Error('quota')};const s=create({localStorage:native});assert.equal(s.getItem('a'),'old');s.setItem('a','new');assert.equal(s.getItem('a'),'new');assert.equal(s.state().status,'unsaved-changes');
}
{
 const native=store({'art-trainer-data-operation-lock':JSON.stringify({owner:'other',expiresAtMs:20000})});const s=create({localStorage:native},{now:()=>10000,tabId:'mine'});assert(s.hasForeignLock());assert.throws(()=>s.setItem('x','blocked'),/restore is active/);
}
console.log('storage-adapter: PASS');
