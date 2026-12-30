export const statuses = ['Running', 'Maintenance', 'Stopped']
export const providers = ['AWS', 'Azure', 'Google Cloud']
export const severities = ['Critical', 'High', 'Medium', 'Low']

export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}

function field(value, name, max) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max,
    name + ' must contain 1–' + max + ' characters.')
  return value.trim()
}

function choice(value, options) {
  check(options.includes(value), 'Choose one of ' + options.join(', ') + '.')
  return value
}

export function emptyBoard() {
  return { resources: [], incidents: [], activity: [], revision: 0 }
}

// Apply a single command to a private snapshot. Persist the entire change atomically.
export function change(snapshot, method, path, data = {}, now = Date.now()) {
  const board = structuredClone(snapshot)
  const { resources, incidents, activity } = board
  const [, collection, id, extra] = path.split('/')
  check(extra === undefined && ['resources', 'incidents'].includes(collection), 'Unknown endpoint.', 404)
  const record = board[collection].find(item => item.id === id)
  if (method === 'POST') check(!id, 'Invalid endpoint.', 404)
  else check(record, 'Record not found.', 404)
  check(data && typeof data === 'object', 'Expected a JSON object.')
  const log = text => activity.unshift({ text, at: now })
  if (collection === 'resources') {
    if (method === 'DELETE') {
      check(!incidents.some(i => i.resourceId === id && !i.resolved),
        'Resolve open incidents before deleting this resource.', 409)
      board.resources = resources.filter(r => r.id !== id)
      log('Deleted ' + record.name)
    } else {
      check(['POST', 'PUT'].includes(method), 'Unsupported operation.', 405)
      const name = field(data.name, 'Name', 60)
      check(!resources.some(r => r.id !== id && r.name.toLowerCase() === name.toLowerCase()),
        'Resource name already exists.', 409)
      const item = {
        id: id || crypto.randomUUID(), name, region: field(data.region, 'Region', 40),
        provider: choice(data.provider, providers), status: choice(data.status, statuses), updated: now
      }
      if (record) Object.assign(record, item)
      else resources.unshift(item)
      log((id ? 'Updated ' : 'Added ') + name + ' · ' + item.status)
    }
  } else if (method === 'POST') {
    const resource = resources.find(r => r.id === data.resourceId)
    check(resource, 'Select an existing resource.')
    const title = field(data.title, 'Title', 120)
    incidents.unshift({ id: crypto.randomUUID(), resourceId: resource.id, name: resource.name,
      title, severity: choice(data.severity, severities), created: now, resolved: null })
    log('Reported ' + title + ' · ' + resource.name)
  } else {
    check(method === 'PATCH' && data.resolved === true, 'Only resolution is supported.')
    check(!record.resolved, 'Incident already resolved.', 409)
    record.resolved = now
    log('Resolved ' + record.title)
  }
  activity.splice(100)
  board.revision++
  return board
}

export function sample() {
  let board = emptyBoard()
  const now = Date.now()
  const names = ['worker-batch-02','analytics-db','cdn-origin','staging-api','auth-service',
    'redis-cache','payments-db','web-prod-01','api-gateway']
  names.forEach((name, i) => {
    board = change(board, 'POST', '/resources', {name, provider: providers[i%3],
      region: ['ap-south-1','East US','asia-south1'][i%3],
      status: statuses[[2,0,0,1,0,0,1,0,0][i]]}, now - (12-i)*86400000)
  })
  ;[6,5,5,3,3,3,2,1,1,0].forEach((days,i) => {
    board = change(board,'POST','/incidents',{resourceId: board.resources[i%9].id,
      title: ['Request timeout','Elevated latency','Slow queries','Cache miss spike','Login timeout',
        'Build failed','Origin unavailable','Replica lag','Queue backlog','High error rate'][i],
      severity: severities[(i+1)%4]}, now-days*86400000-60000)
    if (i<8) board = change(board,'PATCH','/incidents/'+board.incidents[0].id,{resolved:true},now-days*86400000)
  })
  return board
}
