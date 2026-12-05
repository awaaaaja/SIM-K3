import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import { useAdmin } from './store.js'
import './style.css'

const scan = [
  { path: '/p/demo', redirect: '/p/contoh' },
  { path: '/p/:id', name: 'scan', component: () => import('./views/ScanView.vue') },
]
const admin = [
  {
    path: '/', component: () => import('./components/AdminShell.vue'), meta: { admin: true },
    children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', component: () => import('./views/DashboardView.vue'), meta: { title: 'Dashboard' } },
      { path: 'personnel', component: () => import('./views/PersonnelView.vue'), meta: { title: 'Data Personel' } },
      { path: 'personnel/create', component: () => import('./views/PersonForm.vue'), meta: { title: 'Tambah Personel', parent: 'Data Personel' } },
      { path: 'personnel/:id/edit', component: () => import('./views/PersonForm.vue'), meta: { title: 'Edit Personel', parent: 'Data Personel' } },
      { path: 'personnel/:id/detail', component: () => import('./views/PersonDetail.vue'), meta: { title: 'Detail Personel', parent: 'Data Personel' } },
      { path: 'personnel/:id/card', component: () => import('./views/CardView.vue'), meta: { title: 'Kartu Personel', parent: 'Data Personel' } },
      { path: 'documents', component: () => import('./views/DocumentsView.vue'), meta: { title: 'Dokumen Personel' } },
      { path: 'qr-generator', component: () => import('./views/QrView.vue'), meta: { title: 'QR Generator' } },
      { path: 'qr-generator/bulk', component: () => import('./views/QrView.vue'), meta: { title: 'Generate Massal', parent: 'QR Generator' } },
      { path: 'templates', component: () => import('./views/TemplatesView.vue'), meta: { title: 'Template' } },
      { path: 'settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Pengaturan' } },
      { path: 'backup', component: () => import('./views/BackupView.vue'), meta: { title: 'Backup & Restore' } },
    ],
  },
]
const routes = [
  ...scan,
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { title: 'Masuk' } },
  ...admin,
  { path: '/:pathMatch(.*)*', component: () => import('./views/PublicHome.vue') },
]

const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({ top: 0 }) })
router.beforeEach(async (to) => {
  if (!to.matched.some((record) => record.meta.admin)) return true
  const store = useAdmin()
  await store.checkSession()
  if (store.authenticated) return true
  return { path: '/login', query: to.fullPath && to.fullPath !== '/' ? { next: to.fullPath } : {} }
})

createApp(App).use(createPinia()).use(router).mount('#app')
