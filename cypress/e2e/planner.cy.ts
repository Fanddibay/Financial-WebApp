describe('Mobile planner', () => {
  const footer = '.sheet:not([inert]) .sheet-footer button'
  const amount = '.sheet:not([inert]) .cash-input input'
  const confirm = () => cy.get(footer).last().click()
  beforeEach(() => {
    cy.viewport(375, 812)
    cy.visit('/')
    cy.get('.planner-links a').should('have.length', 3)
    cy.window().then((win) => {
      win.localStorage.setItem('fanplanner_language', 'id')
      win.localStorage.setItem(
        'financial_tracker_profile',
        JSON.stringify({ name: 'Dara', showBalance: true }),
      )
    })
    cy.reload()
    cy.get('.balance').should('contain.text', 'Rp 0')
    cy.get('.planner-links a').should('have.length', 3)
  })
  it('uses a monthly limit once and copies it only when missing', () => {
    cy.get('.planner-links a').first().click()
    cy.get('.budget-edit').click()
    cy.get(amount).type('3000000')
    confirm()
    cy.get('.per-day').should('exist')
    cy.get('.plan-month button').last().click()
    cy.contains('button', 'Salin bulan lalu').click()
    cy.get('.budget-edit').should('contain.text', 'Ubah anggaran')
    cy.contains('button', 'Salin bulan lalu').should('not.exist')
    cy.get('.month-jump').click()
    cy.get('.page-heading .plan-icon').first().click()
    cy.get('.plan-hero').should('not.contain.text', '3.000.000')
    cy.reload()
    cy.get('.plan-hero').should('contain.text', '••••••')
  })
  it('records one installment, rejects excess, then settles through the calendar', () => {
    cy.get('.planner-links a').eq(1).click()
    cy.get('.add-debt').click()
    cy.get('.debt-form .segments button').last().click()
    cy.get('.debt-form label > input').first().type('Dinda')
    cy.get(amount).type('300000')
    confirm()
    cy.get('.debts .plan-row').click()
    cy.get('.pay-button').click()
    cy.get(amount).type('300001')
    cy.get(footer).last().should('be.disabled')
    cy.get(amount).clear().type('50000')
    cy.get(footer)
      .last()
      .then((btn) => {
        btn[0].click()
        btn[0].click()
      })
    cy.get('.debt-detail').should('contain.text', '250.000')
    cy.visit('/calendar')
    cy.contains('.calendar-row', 'Dinda').should('contain.text', '250.000').click()
    cy.get('.pay-button').click()
    cy.get('.pay-all').click()
    confirm()
    cy.get('.debt-detail').should('contain.text', 'Lunas')
    cy.visit('/calendar')
    cy.get('.calendar-row').should('not.exist')
    cy.window().then((win) =>
      expect(
        JSON.parse(win.localStorage.getItem('financial_tracker_transactions') || '[]'),
      ).to.have.length(0),
    )
  })
  it('keeps a completed plan outside the cash ledger and supports undo', () => {
    cy.get('.planner-links a').last().click()
    cy.get('.plan-add').click()
    cy.get('.event-form label > input').first().type('Sewa')
    cy.get(amount).type('750000')
    confirm()
    cy.get('.calendar-sums').should('contain.text', '750.000')
    cy.get('.calendar-row').click()
    cy.get('.toggle-event').click()
    cy.get('.calendar-sums').should('not.contain.text', '750.000')
    cy.reload()
    cy.contains('.calendar-row', 'Selesai').click()
    cy.get('.toggle-event').click()
    cy.get('.calendar-sums').should('contain.text', '750.000')
  })
})
