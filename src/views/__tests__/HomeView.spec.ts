import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import i18n from '@/i18n'
import HomeView from '../HomeView.vue'
import { useProfileStore } from '@/stores/profile'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    ...['/budgets', '/debts', '/calendar'].map((path) => ({
      path,
      component: { template: '<div />' },
    })),
  ],
})

describe('HomeView', () => {
  it('renders home content with total balance section', async () => {
    await router.push('/')
    const wrapper = mount(HomeView, {
      global: {
        plugins: [createPinia(), i18n, router],
        stubs: {
          RouterLink: { template: '<a><slot /></a>' },
          'font-awesome-icon': { template: '<span class="fa-icon" />' },
          WeeklyTransactionsBarChart: { template: '<div class="chart-stub" />' },
        },
      },
    })

    // Home shows total balance label (ID: "Total Saldo", EN: "Total Balance")
    expect(wrapper.text()).toMatch(/Total Saldo|Total Balance/)
    wrapper.unmount()
  })

  it('keeps the daily totals private until the balance is revealed', async () => {
    const pinia = createPinia()
    const store = useProfileStore(pinia)
    store.profile.showBalance = false
    const wrapper = mount(HomeView, {
      global: {
        plugins: [pinia, i18n, router],
        stubs: { WeeklyTransactionsBarChart: true },
      },
    })
    const card = wrapper.get('[role="region"]')
    expect(card.text()).not.toContain('Rp 0')
    expect(card.text().match(/Rp •+/g)).toHaveLength(3)
    await card.get('button').trigger('click')
    expect(card.text().match(/Rp 0/g)).toHaveLength(3)
    await card.get('button').trigger('click')
    expect(card.text().match(/Rp •+/g)).toHaveLength(3)
    wrapper.unmount()
  })
})
