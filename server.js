const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'change-this-admin-key';
const DATA = path.join(__dirname, 'data.json');
const sessions = new Map();

const seed = {
  services: [
    {id:1, title:'تصميم شعار بسيط', description:'شعار أنيق لمشروعك مع تعديل واحد.', price:15000, category:'تصميم'},
    {id:2, title:'تنسيق سيرة ذاتية', description:'سيرة ذاتية مرتبة وجاهزة للتقديم.', price:10000, category:'كتابة'},
    {id:3, title:'ترجمة نص قصير', description:'ترجمة عربية/إنجليزية لنصوص عامة.', price:8000, category:'ترجمة'}
  ],
  orders: [],
  users: []
};
function load(){ try{return JSON.parse(fs.readFileSync(DATA,'utf8'));}catch{return seed;} }
let db = load();
function save(){ fs.writeFileSync(DATA, JSON.stringify(db,null,2)); }
function send(res, status, body, type='application/json; charset=utf-8'){
  res.writeHead(status, {'Content-Type':type, 'Cache-Control':'no-store'});
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
function readBody(req){ return new Promise(resolve=>{let s=''; req.on('data',d=>s+=d); req.on('end',()=>{try{resolve(JSON.parse(s||'{}'));}catch{resolve({});}});}); }
function userFor(req){ const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('ts_session='))?.split('=')[1]; return sessions.get(token); }
function safeUser(u){return {id:u.id,name:u.name,email:u.email};}
function hash(p,salt){return crypto.scryptSync(p,salt,64).toString('hex');}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method==='GET' && url.pathname==='/api/services') return send(res,200,db.services);
  if(req.method==='POST' && url.pathname==='/api/register'){
    const b=await readBody(req);
    if(!b.name||!b.email||!b.password||b.password.length<8) return send(res,400,{error:'أدخل الاسم والبريد وكلمة مرور من 8 أحرف على الأقل.'});
    if(db.users.some(u=>u.email===b.email.toLowerCase())) return send(res,409,{error:'البريد مستخدم مسبقاً.'});
    const salt=crypto.randomBytes(16).toString('hex');
    const u={id:crypto.randomUUID(),name:String(b.name).slice(0,60),email:String(b.email).toLowerCase(),salt,pass:hash(b.password,salt)};
    db.users.push(u); save();
    const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,safeUser(u));
    res.setHeader('Set-Cookie',`ts_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    return send(res,201,{user:safeUser(u)});
  }
  if(req.method==='POST' && url.pathname==='/api/login'){
    const b=await readBody(req), u=db.users.find(x=>x.email===String(b.email||'').toLowerCase());
    if(!u||hash(String(b.password||''),u.salt)!==u.pass) return send(res,401,{error:'بيانات الدخول غير صحيحة.'});
    const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,safeUser(u));
    res.setHeader('Set-Cookie',`ts_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    return send(res,200,{user:safeUser(u)});
  }
  if(req.method==='POST' && url.pathname==='/api/logout'){
    const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('ts_session='))?.split('=')[1];
    if(token)sessions.delete(token);
    res.setHeader('Set-Cookie','ts_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return send(res,200,{ok:true});
  }
  if(req.method==='GET' && url.pathname==='/api/me') return send(res,200,{user:userFor(req)||null});
  if(req.method==='POST' && url.pathname==='/api/orders'){
    const user=userFor(req); if(!user)return send(res,401,{error:'سجّل الدخول أولاً.'});
    const b=await readBody(req), service=db.services.find(s=>s.id===Number(b.serviceId));
    if(!service)return send(res,404,{error:'الخدمة غير موجودة.'});
    const order={id:crypto.randomUUID(),userId:user.id,userName:user.name,serviceId:service.id,serviceTitle:service.title,amount:service.price,paymentMethod:String(b.paymentMethod||'تحويل خارجي'),paymentReference:String(b.paymentReference||'').slice(0,120),notes:String(b.notes||'').slice(0,500),status:'awaiting_payment',createdAt:new Date().toISOString()};
    db.orders.push(order);save();return send(res,201,{order});
  }
  if(req.method==='GET' && url.pathname==='/api/orders'){
    const user=userFor(req);if(!user)return send(res,401,{error:'سجّل الدخول أولاً.'});
    return send(res,200,db.orders.filter(o=>o.userId===user.id));
  }
  if(url.pathname.startsWith('/api/admin/')){
    if(req.headers['x-admin-key']!==ADMIN_KEY)return send(res,403,{error:'مفتاح الإدارة غير صحيح.'});
    if(req.method==='GET'&&url.pathname==='/api/admin/orders')return send(res,200,db.orders);
    const m=url.pathname.match(/^\\/api\\/admin\\/orders\\/([^/]+)\\/(confirm|reject)$/);
    if(req.method==='POST'&&m){
      const order=db.orders.find(o=>o.id===m[1]);if(!order)return send(res,404,{error:'الطلب غير موجود.'});
      order.status=m[2]==='confirm'?'paid_confirmed':'payment_rejected';order.updatedAt=new Date().toISOString();save();return send(res,200,{order});
    }
  }
  const file=path.join(__dirname,'public',url.pathname==='/'?'index.html':path.normalize(url.pathname).replace(/^[/\\]+/,''));
  if(!file.startsWith(path.join(__dirname,'public')))return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(e,data)=>{if(e)return send(res,404,'Not found','text/plain; charset=utf-8');send(res,200,data,mime[path.extname(file)]||'application/octet-stream');});
});
server.listen(PORT,()=>console.log(`TaskSouq running at http://localhost:${PORT}`));
