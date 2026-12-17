let filters={q:'',status:'All statuses',start:'',end:'',page:1},customerQuery='',reportYear=localDate().slice(0,4),activePage;
function billResults(){let f=filters;let list=sortedBills().filter(b=>(b.name+' '+b.id+' '+b.city).toLowerCase().includes(f.q.toLowerCase())&&(f.status==='All statuses'||b.status===f.status)&&(!f.start||b.date>=f.start)&&(!f.end||b.date<=f.end));let pages=Math.max(1,Math.ceil(list.length/10));f.page=Math.min(f.page,pages);return billTable(list.slice((f.page-1)*10,f.page*10))+'<div class="pager"><span>'+list.length+' bills · Page '+f.page+' of '+pages+'</span><div>'+btn('Previous','previous','','mini',f.page===1?'disabled':'')+btn('Next','next','','mini',f.page>=pages?'disabled':'')+'</div></div>'}
function billsPage(){return title('Freight bills','Search your bill register and manage payments.',link('bills/new','New freight bill','plus','btn primary'))+'<section class="panel"><div class="filters">'+field('Search bills','q',filters.q,'search','placeholder="Customer or bill number"')+selectField('Status','status',filters.status,['All statuses','Unpaid','Paid','Cancelled'])+field('From date','start',filters.start,'date')+field('To date','end',filters.end,'date')+btn('Clear','clear-filters','','mini')+'</div><div id="results">'+billResults()+'</div></section>'}
function customerRows(){let list=state.customers.filter(c=>(c.name+' '+c.city).toLowerCase().includes(customerQuery.toLowerCase()));return list.length?'<div class="customergrid">'+list.map(c=>'<article class="panel customer"><span class="customericon">'+esc(c.name.split(/\s+/).slice(0,2).map(x=>x[0]).join(''))+'</span><h2>'+esc(c.name)+'</h2><p>'+icon('pin',15)+esc(c.city)+'</p><dl><dt>GST no.</dt><dd>'+esc(c.gst||'—')+'</dd><dt>Phone</dt><dd>'+esc(c.phone||'—')+'</dd></dl>'+btn('Edit customer','customer','edit','btn smallbtn','data-id="'+c.id+'"')+'</article>').join('')+'</div>':empty('No customers found.')}
function customersPage(){return title('Customers','Manage billing details for your customers.',btn('Add customer','customer','plus','btn primary'))+'<div class="searchbox">'+field('Search customers','cq',customerQuery,'search','placeholder="Search by name or city"')+'</div><div id="customers">'+customerRows()+'</div>'}
function editCustomer(id){let c=state.customers.find(c=>c.id===+id)||{};modal(id?'Edit customer':'Add customer','<form id="customer-form" data-id="'+(id||'')+'"><div class="fieldgrid">'+field('Customer name','name',c.name,'text','required maxlength="100"')+field('City','city',c.city,'text','required maxlength="80"')+field('GST no.','gst',c.gst,'text','maxlength="15"')+field('Phone','phone',c.phone,'tel','maxlength="25"')+'</div><button class="btn primary">Save customer</button></form>')}
function reportData(){let m={};for(let b of sortedBills()){if(b.date.startsWith(reportYear)){let month=b.date.slice(0,7);(m[month]||=[]).push(b)}}return Object.entries(m).map(([key,b])=>({key,...periodTotals(b)}))}
function reportsPage(){let rows=reportData(),years=Array.from(new Set([localDate().slice(0,4),...state.bills.map(b=>b.date.slice(0,4))])).sort().reverse();
 return title('Freight reports','Monthly billing and collection totals.',btn('Export CSV','csv','download','btn primary'))+'<section class="panel"><div class="panelhead"><div><h2>Monthly summary</h2><p>Cancelled bills are excluded from freight and payment totals.</p></div><select id="report-year" aria-label="Report year">'+years.map(y=>'<option '+(y===reportYear?'selected':'')+'>'+y+'</option>').join('')+'</select></div>'+(rows.length?'<div class="scroll"><table class="list"><thead><tr><th>Month</th><th>Bills</th><th>Total freight</th><th>Paid</th><th>Unpaid</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+fmtDate(r.key+'-01',{month:'long',year:'numeric'})+'</b></td><td>'+r.count+'</td><td>'+money(r.freight,2)+'</td><td>'+money(r.paid,2)+'</td><td>'+money(r.unpaid,2)+'</td></tr>').join('')+'</tbody></table></div>':empty('No bills for this year.'))+'</section>'
}
function settingsPage(){let c=state.settings;let section=(heading,items)=>'<section class="panel formpanel"><h2>'+heading+'</h2><div class="fieldgrid">'+items.map(([k,n])=>field(n,k,c[k],'text','required maxlength="180"')).join('')+'</div></section>';
 return title('Settings','Manage your company profile and invoice defaults.')+'<form id="settings-form">'+section('Company details',[['name','Company name'],['address','Address'],['phones','Phone numbers'],['email','Email'],['gstin','GSTIN'],['pan','PAN']])+section('Bank details',[['bank','Bank and branch'],['account','Account number'],['ifsc','IFSC']])+'<section class="panel formpanel"><h2>Invoice preferences</h2><div class="fieldgrid">'+field('Next bill number','next',nextNo(),'number','required step="1" min="'+Math.max(1,...state.bills.map(b=>b.id+1))+'" max="999999999"')+field('GST note','note',c.note,'text','required maxlength="180"')+'<label class="field"><span>Authorised signature (PNG, up to 300 KB)</span><input type="file" name="signature" accept="image/png"></label><label class="checkfield"><input type="checkbox" name="showGst" '+(c.showGst?'checked':'')+'>Show GST on new bills and add 5% to payable</label></div>'+(c.signature?'<img class="sigpreview" src="'+esc(c.signature)+'" alt="Current signature"><label><input type="checkbox" name="removeSignature"> Remove signature</label>':'')+'</section><button class="btn primary">Save settings</button></form><section class="panel formpanel localpanel"><h2>Workspace database</h2><p>Bills, customers, and settings are stored in PostgreSQL.</p>'+(state.sample?'<p>This workspace includes sample bills and customers. Clear the examples to start your own register.</p>'+btn('Clear sample records','clear-samples','','btn'):'')+'</section><form id="password-form" class="panel formpanel localpanel"><h2>Change password</h2><div class="fieldgrid">'+field('Current password','currentPassword','','password','required autocomplete="current-password"')+field('New password (min 8 characters)','newPassword','','password','required minlength="8" autocomplete="new-password"')+'</div><button class="btn primary">Update password</button></form>'
}
function render(){let [p='dashboard',id,action]=location.hash.replace(/^#\/?/,'').split('/');if(!p)p='dashboard';if(!navigation.some(n=>n[0]===p))p='dashboard';activePage=p;if(!(p==='bills'&&(id==='new'||action==='edit')))draftKey='';chrome(p);let html=p==='dashboard'?dashboard():p==='customers'?customersPage():p==='settings'?settingsPage():p==='reports'?reportsPage():id==='new'||action==='edit'?formPage(id==='new'?null:id):id?billPage(id):billsPage();$('#main').innerHTML=html;document.title=($('#main h1')?.textContent||'Workspace')+' · G.S. Transport';document.body.classList.remove('navopen');if($('#modal').open)$('#modal').close()}
document.addEventListener('input',e=>{let t=e.target;if(t.closest('#bill-form'))updateDraft(t);else if(t.closest('.filters')){filters[t.name]=t.value;filters.page=1;$('#results').innerHTML=billResults()}else if(t.name==='cq'){customerQuery=t.value;$('#customers').innerHTML=customerRows()}});
document.addEventListener('change',e=>{if(e.target.id==='chartdays'){chartDays=Number(e.target.value);render()}if(e.target.id==='report-year'){reportYear=e.target.value;render()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('#bill-form input')){e.preventDefault();let inputs=$$('#bill-form input:not([readonly]),#bill-form select,#bill-form button');inputs[inputs.indexOf(e.target)+1]?.focus()}if(e.key==='Escape')document.body.classList.remove('navopen')});
document.addEventListener('submit',async e=>{
 e.preventDefault();let f=e.target,values=Object.fromEntries(new FormData(f));
 if(f.id==='bill-form'){let save=f.querySelector('button:not([type])');if(save)save.disabled=true;try{await saveBill()}finally{if(save)save.disabled=false}}
 if(f.id==='customer-form'){
  let id=+f.dataset.id||null;values.name=values.name.trim();values.city=values.city.trim();if(!values.name||!values.city){notify('Enter a customer name and city.');return}
  let save=f.querySelector('button');if(save)save.disabled=true;
  try{
   const res=await apiRequest(id?'/api/customers/'+id:'/api/customers',{method:id?'PUT':'POST',body:JSON.stringify({name:values.name,city:values.city,gst:values.gst||'',phone:values.phone||''})});
   upsertCustomerInState(res.customer);
   render();notify('Customer saved.');
  }catch(err){notify(err.message||'Unable to save customer.')}finally{if(save)save.disabled=false}
 }
 if(f.id==='settings-form'){
  let file=values.signature,signature=values.removeSignature?'':state.settings.signature;delete values.removeSignature;
  if(file?.size){if(file.type!=='image/png'||file.size>307200){notify('Choose a PNG image under 300 KB.');return}signature=await new Promise(resolve=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>resolve(null);reader.readAsDataURL(file)});if(!signature){notify('Unable to read the signature image.');return}}
  let save=f.querySelector('button');if(save)save.disabled=true;
  try{
   const payload={...values,next:Number(values.next),showGst:!!values.showGst,signature};
   const res=await apiRequest('/api/settings',{method:'PUT',body:JSON.stringify(payload)});
   state.settings=res.settings;
   render();notify('Settings saved.');
  }catch(err){notify(err.message||'Unable to save settings.')}finally{if(save)save.disabled=false}
 }
 if(f.id==='password-form'){
  let save=f.querySelector('button');if(save)save.disabled=true;
  try{
   await apiRequest('/api/auth/password',{method:'POST',body:JSON.stringify({currentPassword:values.currentPassword,newPassword:values.newPassword})});
   f.reset();notify('Password updated.');
  }catch(err){notify(err.message||'Unable to update password.')}finally{if(save)save.disabled=false}
 }
});
document.addEventListener('click',async e=>{
 let el=e.target.closest('[data-act]');if(!el){if(e.target.closest('#modal a'))$('#modal').close();if(document.body.classList.contains('navopen')&&!e.target.closest('#sidebar'))document.body.classList.remove('navopen');return}
 let a=el.dataset.act,id=Number(el.dataset.id),b=state.bills.find(b=>b.id===id);
 if(a==='menu')document.body.classList.toggle('navopen');
 if(a==='logout'){try{await fetch('/api/auth/logout',{method:'POST'})}finally{window.location.href='/login'};return}
 if(a==='close')$('#modal').close();
 if(a==='theme'){let dark=document.body.classList.toggle('dark');try{localStorage.setItem('gs-theme',dark?'dark':'light')}catch{}chrome(activePage)}
 if(a==='actions')billActions(id);
 if(a==='print'||a==='print-id'){if($('#modal').open)$('#modal').close();printBill(b||currentBill())}
 if(a==='share'&&b){let text='Freight bill #'+b.id+' · '+b.name+'\n'+fmtDate(b.date)+' · '+b.rows[0].from+' to '+b.rows[0].to+'\nTotal payable: '+money(payable(b),2)+' · '+b.status+'\n'+(b.issuer||state.settings).name;window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer')}
 if(a==='duplicate'&&b){draft={...structuredClone(b),date:localDate(),status:'Unpaid',issuer:{...state.settings},showGst:state.settings.showGst};delete draft.id;editId=null;draftKey='#/bills/new';location.hash='/bills/new';notify('Review the copy and save it as a new bill.')}
 if(a==='void')modal('Cancel bill #'+id+'?','<p>The bill will remain in your register with its original number and a cancelled watermark.</p><div class="toolbar">'+btn('Keep bill','close')+btn('Cancel bill','confirm-void','','btn danger','data-id="'+id+'"')+'</div>');
 if(a==='paid'||a==='confirm-void'){
  el.disabled=true;
  try{
   const res=await apiRequest('/api/bills/'+id+'/status',{method:'PATCH',body:JSON.stringify({status:a==='paid'?'Paid':'Cancelled'})});
   upsertBillInState(res.bill);
   render();notify(a==='paid'?'Bill marked paid.':'Bill cancelled.');
  }catch(err){notify(err.message||'Unable to update bill status.');el.disabled=false}
 }
 if(a==='add-row'||a==='remove-row'){if(a==='add-row'&&draft.rows.length<20)draft.rows.push(blankRow());if(a==='remove-row'&&draft.rows.length>1)draft.rows.splice(+el.dataset.idx,1);let pos=scrollY;render();scrollTo(0,pos);if(a==='add-row')$('#bill-form [name="r-'+(draft.rows.length-1)+'-gc"]').focus()}
 if(a==='customer')editCustomer(el.dataset.id);
 if(a==='previous'||a==='next'){filters.page+=a==='next'?1:-1;$('#results').innerHTML=billResults()}
 if(a==='clear-filters'){filters={q:'',status:'All statuses',start:'',end:'',page:1};render()}
 if(a==='csv'){let l=document.createElement('a');l.href='/api/reports/export.csv?year='+encodeURIComponent(reportYear);l.download='GS-Transport-'+reportYear+'.csv';l.click()}
 if(a==='clear-samples')modal('Clear sample records?','<p>This removes the original example bills and unused example customers. Bills you created will stay in your register.</p><div class="toolbar">'+btn('Keep examples','close')+btn('Clear samples','confirm-clear','','btn danger')+'</div>');
 if(a==='confirm-clear'){
  el.disabled=true;
  try{
   state=await apiRequest('/api/workspace/clear-samples',{method:'POST'});
   render();notify('Sample records cleared.');
  }catch(err){notify(err.message||'Unable to clear sample records.');el.disabled=false}
 }
});
window.addEventListener('hashchange',()=>{if(workspaceLoaded){render();window.scrollTo(0,0)}});
try{if(localStorage.getItem('gs-theme')==='dark')document.body.classList.add('dark')}catch{}
(async()=>{
 chrome('dashboard');
 $('#main').innerHTML='<div class="empty"><p>Loading workspace...</p></div>';
 await loadWorkspace();
 render();
 if(storageProblem)notify('Unable to reach the backend server. Please start the server and reload.');
})();

