import { defineStore } from 'pinia'
import { defaultSettings } from '../shared/schema.js'
import { api, json } from './lib.js'

export const useAdmin = defineStore('admin', {
  state: () => ({ personnel: [], settings: structuredClone(defaultSettings), cloudConfigured: false, loading: true, error: '', notices: [] }),
  actions: {
    async load() {
      this.loading = true
      try {
        const data = await api('/api/admin/bootstrap')
        Object.assign(this, data, { error: '' })
      } catch (error) { this.error = error.message }
      finally { this.loading = false }
    },
    upsert(record) {
      const index = this.personnel.findIndex(({ id }) => id === record.id)
      if (index < 0) this.personnel.unshift(record)
      else this.personnel[index] = record
      if (record.syncPending) this.notify('Perubahan tersimpan lokal. Sinkronkan ulang profil publik dari detail personel.', 'warning')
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
