'use strict';
const company={name:'G.S. Transport',address:'219, Maruthu Pandiar Mettutheru, Sivakasi – 626 123',phones:'90926 00407, 97900 96474',email:'gstransport22@gmail.com',gstin:'33CNZPB8411L1ZL',pan:'CNZPB8411L',bank:'TMB – Palaniandavarpuram_cy Branch, Sivakasi',account:'435150050800132',ifsc:'TMBL0000435',note:'GST @ 5% on freight will be payable by the party.',next:1521,showGst:false,signature:''};
function localDate(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function dateOffset(n){let d=new Date();d.setDate(d.getDate()+n);return localDate(d)}
const fmtDate=(s,opts={day:'2-digit',month:'short',year:'numeric'})=>new Date(s+'T12:00:00').toLocaleDateString('en-IN',opts);
const number=(v,digits=0)=>Number(v||0).toLocaleString('en-IN',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const money=(v,digits=0)=>'₹'+number(v,digits);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const amount=r=>Math.round(Number(r.weight||0)*Number(r.rate||0)/1000);
const total=b=>b.rows.reduce((s,r)=>s+amount(r),0);
const weight=b=>b.rows.reduce((s,r)=>s+Number(r.weight||0),0);
const payable=b=>total(b)+(b.showGst?Math.round(total(b)*0.05):0);
function words(n){
 const small='Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' '),tens='- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
 function say(x){if(x<20)return small[x];for(const [v,label] of [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[100,'Hundred']])if(x>=v)return say(Math.floor(x/v))+' '+label+(x%v?' '+say(x%v):'');return tens[Math.floor(x/10)]+(x%10?' '+small[x%10]:'')}
 return 'Rupees '+say(Math.round(n)||0)+' Only'
}
let state={customers:[],bills:[],settings:{...company},sample:false};
let storageProblem=false,workspaceLoaded=false;
async function apiRequest(path,options={}){
 const headers={...(options.headers||{})};
 if(options.body&&!headers['Content-Type'])headers['Content-Type']='application/json';
 const res=await fetch(path,{...options,headers});
 if(res.status===401){window.location.href='/login';throw new Error('Session expired. Please sign in.')}
 const text=await res.text();
 let data=null;
 if(text){try{data=JSON.parse(text)}catch{data=null}}
 if(!res.ok)throw new Error(data?.error||'Request failed.');
 return data;
}
async function loadWorkspace(){
 try{
  const data=await apiRequest('/api/workspace');
  state=data;
  storageProblem=false;
 }catch{
  storageProblem=true;
 }finally{
  workspaceLoaded=true;
 }
}
function upsertCustomerInState(customer){
 if(!customer)return;
 const idx=state.customers.findIndex(c=>c.id===customer.id);
 if(idx>=0)state.customers[idx]=customer;else state.customers.push(customer);
}
function upsertBillInState(bill,customer,settings){
 if(bill){
  const idx=state.bills.findIndex(b=>b.id===bill.id);
  if(idx>=0)state.bills[idx]=bill;else state.bills.push(bill);
 }
 if(customer)upsertCustomerInState(customer);
 if(settings)state.settings=settings;
}
const blankRow=()=>({gcDate:localDate(),gc:'',from:'Sivakasi',to:'',packs:'',goods:'',weight:'',rate:''});
const newBill=()=>({date:localDate(),name:'',city:'',gst:'',status:'Unpaid',mode:'Cheque / RTGS',showGst:state.settings.showGst,rows:[blankRow()]});
const sortedBills=()=>[...state.bills].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
const nextNo=()=>Math.max(Number(state.settings.next),...state.bills.map(b=>b.id+1));
