import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

test('sample dashboard renders summary, controls and recent data',async()=>{
  const vite=await createServer({server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  try {
    const {default:App}=await vite.ssrLoadModule('/src/App.jsx')
    const html=renderToString(React.createElement(App,{preview:true}))
    for(const label of ['Resource health','Open incidents','Add resource','api-gateway','67%','Demo workspace']) {
      assert.ok(html.includes(label),label)
    }
  } finally {
    await vite.close()
  }
})
