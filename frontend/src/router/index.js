import { createRouter, createWebHashHistory } from 'vue-router'
import { pages } from '../utils/constants.js'

const views = {
  overview: () => import('../views/Overview.vue'),
  console: () => import('../views/Console.vue'),
  cockpit: () => import('../views/Cockpit.vue'),
  tasks: () => import('../views/Tasks.vue'),
  route: () => import('../views/Route.vue'),
  material: () => import('../views/Material.vue'),
  review: () => import('../views/Review.vue'),
  aicenter: () => import('../views/AICenter.vue'),
  report: () => import('../views/Report.vue'),
  mobile: () => import('../views/Mobile.vue'),
  rules: () => import('../views/Rules.vue'),
  governance: () => import('../views/Governance.vue'),
  edge: () => import('../views/Edge.vue'),
  knowledge: () => import('../views/Knowledge.vue'),
  fallback: () => import('../views/Fallback.vue'),
  audit: () => import('../views/Audit.vue'),
  assets: () => import('../views/Assets.vue'),
  alerts: () => import('../views/Alerts.vue'),
  reports: () => import('../views/Reports.vue')
}

const routes = [
  { path: '/', redirect: '/overview' },
  ...pages.map((page) => ({ path: `/${page.id}`, name: page.id, component: views[page.id], meta: page }))
]

export default createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior() { return { top: 0 } }
})
