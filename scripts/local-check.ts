import { Readable } from 'node:stream'
import { loadEnv, type Plugin } from 'vite'
import { validateSubmission } from '../worker/index.ts'

// No GitHub credentials or persistence in this development-only form check.
export const localCheck: Plugin = {
  name: 'local-submission-check',
  apply: 'serve',
  configureServer(server) {
    const { INVITATION_CODE } = loadEnv(server.config.mode, server.config.root, 'INVITATION_CODE')
    let reset = 0
    let attempts = 0
    server.middlewares.use('/check-draft', async (req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'application/json')
      function reply(status: number, error?: string) {
        res.statusCode = status
        res.end(JSON.stringify(error ? { error } : { checked: true }))
      }
      const { host, origin } = req.headers
      if (
        req.method !== 'POST' ||
        !host ||
        !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
        origin !== 'http://' + host ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
      )
        return reply(403, 'Use the local preview on this computer.')
      if (Date.now() >= reset) {
        reset = Date.now() + 60000
        attempts = 0
      }
      if (++attempts > 6) return reply(429, 'Please wait a minute and try again.')
      try {
        const request = new Request(origin + '/check-draft', {
          method: 'POST',
          headers: req.headers as Record<string, string>,
          body: Readable.toWeb(req),
          duplex: 'half',
        } as RequestInit)
        const result = await validateSubmission(request, INVITATION_CODE)
        if ('error' in result) return reply(result.status, result.error)
        reply(200)
      } catch {
        reply(400, 'Could not check the draft.')
      }
    })
  },
}
