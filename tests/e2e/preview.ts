import { test as base } from '@playwright/test'
import { preview } from 'vite'

export const test = base.extend<object, { previewOrigin: string }>({
  previewOrigin: [async ({}, use) => {
    const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } })
    try {
      const address = server.httpServer.address()
      if (!address || typeof address === 'string') throw new Error('测试预览服务没有绑定 TCP 端口')
      await use(`http://127.0.0.1:${address.port}`)
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.httpServer.close((error) => error ? reject(error) : resolve())
      })
    }
  }, { scope: 'worker' }],
  baseURL: async ({ previewOrigin }, use) => {
    await use(previewOrigin)
  },
})
