import React,{useEffect,useState} from 'react'
import {Cloud,LayoutDashboard,Server,Activity,TriangleAlert,Sun,Moon,Plus,LogOut,Pencil,Trash2,X,Search,ArrowRight} from 'lucide-react'
import {change,sample,statuses,providers,severities} from '../domain'
import Insights from './Insights'

const tabs = ['Overview','Resources','Incidents','Activity']
const icons = [LayoutDashboard,Server,TriangleAlert,Activity]
const date = ms => new Date(ms).toLocaleString('en',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const brand = <div className="brand flex items-center gap-2"><Cloud size={29}/>CloudPulse</div>

async function request(path,method='GET',data) {
  const response = await fetch('/api'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result = await response.json()
  if(!response.ok) throw Object.assign(new Error(result.error),{status:response.status})
  return result
}

function Form({mode,item,resources}) {
  if(mode==='Delete resource') return <p>Remove {item.name}? Resolved incident history will remain.</p>
  const select = (name,label,options,value)=><label>{label}<select name={name} defaultValue={value}>
    {options.map(o=><option key={o}>{o}</option>)}</select></label>
  if(mode==='Report incident') return <>
    <label>Incident title<input required maxLength={120} name="title" placeholder="Elevated response time"/></label>
    <label>Resource<select name="resourceId" required>{resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    {select('severity','Severity',severities,'Medium')}
  </>
  return <>
    <label>Resource name<input name="name" required maxLength={60} defaultValue={item?.name} placeholder="api-prod-01"/></label>
    {select('provider','Cloud provider',providers,item?.provider)}
    <label>Region<input name="region" required maxLength={40} defaultValue={item?.region} placeholder="ap-south-1"/></label>
    {select('status','Status',statuses,item?.status)}
  </>
}

export default function App({preview=false}){
  const [user,setUser]=useState(()=>preview?{email:"Sample workspace",board:sample()}:null), [loading,setLoading]=useState(!preview)
  const [register,setRegister]=useState(false), [demo,setDemo]=useState(preview)
  const [dark,setDark]=useState(false), [page,setPage]=useState(0)
  const [modal,setModal]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false)
  const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[sort,setSort]=useState('Recent')
  const startDemo=()=>{setDemo(true);setUser({email:'Sample workspace',board:sample()});setError('')}
  useEffect(()=>{
    if(preview) return
    request('/board').then(setUser).catch(e=>{if(e.status!==401)setError('Cannot reach the API.')}).finally(()=>setLoading(false))
  },[])
  function navigate(index){setPage(index);setQuery('');setFilter('');setError('');setSort('Recent')}
  function open(mode,item){setModal(mode?{mode,item}:null);setError('')}
  function leave(){setUser(null);setDemo(false);open();navigate(0)}
  async function run(action){
    setBusy(true);setError('')
    try{await action()}catch(e){
      if(e.status===401 && user) leave()
      setError(e.message)
    }finally{setBusy(false)}
  }
  const warning=error && <p role="alert">{error}</p>
  if(loading || (preview&&!user))return <main>Loading workspace…</main>
  if(!user)return <main className="auth"><article>{brand}<h1>{register?'Create account':'Sign in'}</h1>
    <form onSubmit={e=>{
      e.preventDefault()
      const values=Object.fromEntries(new FormData(e.currentTarget))
      run(async()=>setUser(await request(register?'/register':'/login','POST',values)))
    }}>
      <label>Email<input type="email" name="email" required autoComplete="email"/></label>
      <label>Password<input type="password" name="password" minLength={10} maxLength={128} required placeholder="At least 10 characters" autoComplete={register?'new-password':'current-password'}/></label>
      {warning}<button className="primary" disabled={busy}>{register?'Create account':'Sign in'}</button>
    </form>
    <button disabled={busy} onClick={()=>{setRegister(!register);setError('')}}>{register?'Back to sign in':'Create an account'}</button>
    <button disabled={busy} onClick={startDemo}>Explore sample data <ArrowRight size={16}/></button>
  </article></main>
  const {board}=user
  const {resources,incidents,activity}=board
  const reporting=page===2
  const action=reporting?'Report incident':'Add resource'
  const rows = (reporting?incidents:resources).filter(r=>
    (!filter || (reporting?(r.resolved?'Resolved':'Open'):r.status)===filter) &&
    [r.name,r.region,r.provider,r.title,r.severity].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>sort==='Name'?a.name.localeCompare(b.name):(b.updated||b.created)-(a.updated||a.created))
  function save(method,path,values){
    run(async()=>{
      const updated=demo?change(board,method,path,values):
        (await request(path,method,{...values,revision:board.revision})).board
      setUser({...user,board:updated});open();setQuery('');setFilter('')
    })
  }
  function submit(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    const id=modal.item?.id
    if(modal.mode==='Report incident')save('POST','/incidents',values)
    else save(!id?'POST':modal.mode==='Delete resource'?'DELETE':'PUT','/resources'+(id?'/'+id:''),values)
  }
  return <div className={dark?'dark shell':'shell'}>
    <aside>{brand}<nav>{tabs.map((name,i)=>{
      const Icon=icons[i]
      return <button key={name} className={page===i?'active':''} onClick={()=>navigate(i)}><Icon size={18}/>{name}</button>
    })}</nav><div className="account">{user.email}</div></aside>
    <main>
      <header className="flex items-center justify-between gap-2">
        <h1>{tabs[page]}</h1>
        <div className="flex gap-2">
          <button title="Toggle theme" onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button>
          {!preview&&<button title={demo?'Exit demo':'Sign out'} disabled={busy} onClick={()=>run(async()=>{if(!demo)await request('/logout','POST',{});leave()})}><LogOut/></button>}
          {page!==3&&<button className="primary" disabled={reporting&&!resources.length} onClick={()=>open(action)}><Plus/>{action}</button>}
        </div>
      </header>
      {demo&&<div className="notice">Demo workspace · Sample data resets on refresh.</div>}
      {!modal&&warning}
      {!page&&<Insights {...board}/>}
      <article className="tableCard">
        <h2>{page===3?'Recent changes':reporting?'Incident log':page?'All resources':'Recently updated resources'}
          {!page&&<button onClick={()=>navigate(1)}>View all <ArrowRight/></button>}</h2>
        {page===3?<>{activity.map((a,i)=><div key={i} className="event"><Activity/>{a.text}<small>{date(a.at)}</small></div>)}
          {!activity.length&&<p>No changes recorded yet.</p>}</>:<>
        {!!page&&<div className="tools flex gap-2 flex-wrap">
          <div className="flex items-center gap-2"><Search/><input aria-label="Search" placeholder="Search…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
          <select aria-label="Filter status" value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">All statuses</option>{(reporting?['Open','Resolved']:statuses).map(s=><option key={s}>{s}</option>)}</select>
          <select aria-label="Sort by" value={sort} onChange={e=>setSort(e.target.value)}><option>Recent</option><option>Name</option></select>
        </div>}
        <div className="overflow-auto"><table><thead><tr>
          {(reporting?['Incident','Resource','Severity','Status','Reported','Action']:['Resource','Provider','Region','Status','Updated','Actions']).map(h=><th key={h}>{h}</th>)}
        </tr></thead><tbody>{rows.slice(0,page?rows.length:5).map(r=>{
          const status=reporting?r.resolved?'Resolved':'Open':r.status
          return <tr key={r.id}><td><b>{reporting?r.title:r.name}</b></td><td>{reporting?r.name:r.provider}</td><td>{reporting?r.severity:r.region}</td>
            <td><span className={'pill '+status}>{status}</span></td><td>{date(r.updated||r.created)}</td>
            <td><div className="flex">{reporting?r.resolved?date(r.resolved):<button disabled={busy} onClick={()=>save('PATCH','/incidents/'+r.id,{resolved:true})}>Resolve</button>:<>
              <button title={'Edit '+r.name} onClick={()=>open('Edit resource',r)}><Pencil/></button>
              <button title={'Delete '+r.name} onClick={()=>open('Delete resource',r)}><Trash2/></button></>}</div></td></tr>
        })}</tbody></table></div>
        {!rows.length&&<p>{!resources.length?'Add a resource to start tracking infrastructure.':'No matching records.'}</p>}
        </>}
      </article>
    </main>
    {modal&&<dialog aria-labelledby="dialog-title" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>open()}>
      <h2 id="dialog-title">{modal.mode}<button title="Close" onClick={()=>open()}><X/></button></h2>
      <form onSubmit={submit}><Form {...modal} resources={resources}/>{warning}
        <button disabled={busy} className="primary">{busy?'Saving…':modal.mode==='Edit resource'?'Save changes':modal.mode}</button>
      </form>
    </dialog>}
  </div>
}
