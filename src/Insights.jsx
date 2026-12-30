import React from 'react'
import {AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer} from 'recharts'
import {Server, CircleCheck, Wrench, TriangleAlert} from 'lucide-react'
import {statuses} from '../domain'

export default function Insights({resources,incidents}) {
  const counts = statuses.map(s=>resources.filter(r=>r.status===s).length)
  const trend = Array.from({length:7},(_,i)=>{
    const day = new Date()
    day.setDate(day.getDate()-6+i)
    return {day:day.toLocaleDateString('en',{weekday:'short'}),
      Reported:incidents.filter(t=>new Date(t.created).toDateString()===day.toDateString()).length}
  })
  const total = resources.length
  const cards = [['Resources',total,Server],['Running',counts[0],CircleCheck],
    ['Maintenance',counts[1],Wrench],['Open incidents',incidents.filter(t=>!t.resolved).length,TriangleAlert]]
  const angle = i=>total ? 360*i/total : 0
  return <>
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map(([label,value,Icon],i)=><article className={'metric c'+i} key={label}>
        <span><Icon size={19}/></span><div>{label}<strong>{value}</strong></div>
      </article>)}
    </section>
    <section className="charts grid gap-4">
      <article><h2>Incident reports <small>Last 7 days</small></h2>
        <ResponsiveContainer width="100%" height={168}>
          <AreaChart data={trend} margin={{top:12,right:18,left:-28,bottom:0}}>
            <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7363fc" stopOpacity=".32"/><stop offset="100%" stopColor="#7363fc" stopOpacity=".01"/>
            </linearGradient></defs>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4"/>
            <XAxis dataKey="day" tickLine={false} axisLine={false} dy={6}/>
            <YAxis allowDecimals={false} axisLine={false} tickLine={false}/>
            <Tooltip contentStyle={{background:'var(--card)',borderRadius:10}}/>
            <Area type="monotone" dataKey="Reported" stroke="#7765fa" strokeWidth={3} fill="url(#fill)" dot={{r:3,fill:'var(--card)'}} isAnimationActive={false}/>
          </AreaChart>
        </ResponsiveContainer>
      </article>
      <article><h2>Resource health</h2><div className="health flex items-center justify-evenly gap-4">
        <div className="ring" style={{background:total?'conic-gradient(#19b891 '+angle(counts[0])+'deg,#eba436 0 '+angle(total-counts[2])+'deg,#94a3b8 0)':'var(--line)'}}>
          <div><b>{total?Math.round(100*counts[0]/total)+'%':'—'}</b>Running</div>
        </div>
        <div>{statuses.map((s,i)=><p key={s}><i className={s}/>{s}<b>{counts[i]}</b></p>)}</div>
      </div></article>
    </section>
  </>
}
