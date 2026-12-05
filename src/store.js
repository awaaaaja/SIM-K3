import { defineStore } from 'pinia'
import { defaultSettings } from '../shared/schema.js'
import { api, json } from './lib.js'

export const useAdmin = defineStore('admin', {
  state: () => ({
    personnel: [], settings: structuredClone(defaultSettings), cloudConfigured: false,
    mode: 'local', uploadMode: 'multipart', loading: true, error: '', notices: [],
    authChecked: false, authenticated: false, authLocal: false, needsPassword: false,
  }),
  actions: {
    async checkSession() {
      if (this.authChecked) return this.authenticated
      try {
        const session = await api('/api/admin/session')
        this.authChecked = true
        this.authenticated = Boolean(session.authenticated)
        this.authLocal = Boolean(session.local)
        this.mode = session.mode ?? this.mode
        this.needsPassword = Boolean(session.needsPassword)
        this.cloudConfigured = Boolean(session.cloudConfigured)
      } catch {
        this.authChecked = true
        this.authenticated = false
      }
      return this.authenticated
    },
    async load() {
      this.loading = true
      try {
        await this.checkSession()
        if (!this.authenticated) { this.error = ''; return }
        const data = await api('/api/admin/bootstrap')
        Object.assign(this, data, { error: '' })
      } catch (error) {
        this.error = error.message
        if (/sesi|masuk/i.test(error.message)) { this.authChecked = true; this.authenticated = false }
      } finally { this.loading = false }
    },
    async login(password) {
      await api('/api/admin/login', json('POST', { password }))
      this.authChecked = false
      await this.checkSession()
    },
    async logout() {
      try { await api('/api/admin/logout', { method: 'POST' }) } finally {
        this.authChecked = true
        this.authenticated = false
        this.personnel = []
      }
    },
    upsert(record) {
      const index = this.personnel.findIndex(({ id }) => id === record.id)
      if (index < 0) this.personnel.unshift(record)
      else this.personnel[index] = record
      if (record.syncPending) this.notify('Perubahan tersimpan. Sinkronkan ulang profil publik dari detail personel.', 'warning')
      return record
    },
    async mutate(path, options) {
      return this.upsert(await api(`/api/admin/personnel${path}`, options))
    },
    async saveSettings(settings) {
      this.settings = await api('/api/admin/settings', json('PUT', settings))
    },
    notify(message, tone = 'success') {
      const id = crypto.randomUUID()
      this.notices.push({ id, message, tone })
      setTimeout(() => { this.notices = this.notices.filter((item) => item.id !== id) }, 5500)
    },
  },
})
