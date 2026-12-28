describe('Fanplanner Premium', () => {
  const footer = '.sheet:not([inert]) .sheet-footer button'
  const apply = () => cy.get(footer).last().click()
  const stored = 'financial_tracker_avatar'
  beforeEach(() => {
    cy.viewport(390, 844)
    cy.intercept('POST', '**/functions/v1/*-license', (req) => {
      req.reply({
        success: true,
        data: {
          token: 'test-only',
          device_id: req.body.device_id || req.body.deviceId,
          status: 'active',
        },
      })
    })
    cy.visit('/profile')
    cy.get('.portrait').should('be.visible')
  })
  it('shows current plan limits before payment and preserves Basic after preview', () => {
    cy.get('.header-tools button.header-control:not(.inbox-trigger)').click()
    cy.get('.plan-comparison tbody tr').should('have.length', 7)
    cy.get('.plan-comparison tbody td.premium').should('have.attr', 'rowspan', '7')
    cy.get('.plan-comparison tbody td:not(.premium)').should(($cells) => {
      expect(Array.from($cells, (cell) => cell.textContent?.trim())).to.deep.equal([
        '10/hari',
        '3/hari',
        '3/hari',
        '3/hari',
        '1×/3 hari',
        '2',
        '1',
      ])
    })
    cy.get('.collection-link').should('contain', '24 avatar eksklusif')
    cy.get('.editions button').eq(1).click()
    cy.get('.membership').should('have.attr', 'data-edition', 'jade')
    apply()
    cy.contains('.sheet-header', 'Pilih Metode Pembayaran').should('be.visible')
    cy.get('.sheet:not([inert]) .sheet-close').click()
    cy.get('.app-shell').should('not.have.attr', 'data-edition')
    cy.window().then((win) =>
      expect(win.localStorage.getItem('fanplanner_card_edition')).to.eq(null),
    )
  })
  it('lets Basic preview paid styles without saving or charging', () => {
    cy.get('.portrait').click()
    cy.get('.heads button').should('have.length', 8).first().click()
    apply()
    cy.window().then((win) => {
      const previous = win.localStorage.getItem(stored)
      cy.get('.portrait').click()
      cy.get('.collection button').eq(1).click()
      cy.get('.heads .padlock').should('have.length', 8)
      cy.get('.heads button').eq(1).click()
      cy.get('.backdrop-tones button').eq(2).click()
      cy.get('.studio [role=status]').should('be.visible')
      cy.get('.collection button').first().click()
      cy.get(footer).last().should('be.disabled')
      cy.get('.collection button').last().click()
      cy.get('.heads button').last().click()
      apply()
      cy.get('.sheet:not([inert]) .sheet-body img').should('have.length.at.least', 4)
      cy.get('.sheet:not([inert]) .sheet-close').click()
      cy.get('.app-shell').should('not.have.attr', 'data-edition')
      cy.then(() => expect(win.localStorage.getItem(stored)).to.eq(previous))
    })
  })
  it('activates, applies Jade and keeps a chosen premium avatar through reload', () => {
    cy.get('#license summary').click()
    cy.get('#code').type('test-only')
    cy.get('#license form [type=submit]').click()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'onyx')
    cy.get('.sheet:not([inert]) .editions button').eq(1).click()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'onyx')
    apply()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'jade')
    cy.get('.edition-link').click()
    cy.get('.membership summary').click()
    cy.get('.plan-comparison').should('be.visible')
    cy.get('.collection-link').click()
    cy.get('.heads button').should('have.length', 8)
    cy.get('.heads .padlock').should('not.exist')
    cy.get('.collection button').eq(2).click()
    cy.get('.heads button').first().click()
    cy.get('.backdrop-tones button').eq(3).click()
    apply()
    cy.get('.portrait img').should('be.visible')
    cy.reload()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'jade')
    cy.get('.header-avatar img').should('be.visible')
    cy.get('.portrait').click()
    cy.get('.collection button').eq(2).should('have.attr', 'aria-pressed', 'true')
    cy.get('.backdrop-tones button').eq(3).should('have.attr', 'aria-pressed', 'true')
    cy.get('.heads button').first().should('have.attr', 'aria-pressed', 'true')
    cy.get('.sheet-close').click()
    cy.get('.wordmark').click()
    cy.get('.balance .summit-art').should('exist')
  })

  it('previews a custom color, allows a MinFan override and restores the app theme', () => {
    cy.get('#license summary').click()
    cy.get('#code').type('test-only')
    cy.get('#license form [type=submit]').click()
    cy.get('.editions .custom').click()
    cy.get('.own-tone input').invoke('val', '#1463bd').trigger('input')
    cy.get('.membership').should('have.attr', 'data-edition', 'custom')
    cy.get('.app-shell').should('have.attr', 'data-edition', 'onyx')
    apply()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'custom')
    cy.get('.chat-button').should('have.attr', 'data-edition', 'custom')
    cy.get('.chat-button').click()
    cy.get('.theme-trigger').click()
    cy.get('.follow').should('have.attr', 'aria-pressed', 'true')
    cy.get('.sheet:not([inert]) .editions button').eq(1).click()
    cy.get('.theme-sample').should('have.attr', 'data-edition', 'jade')
    cy.get('.sheet:not([inert]) .sheet-close').click()
    cy.get('.chat-panel').should('have.attr', 'data-edition', 'custom')
    cy.get('.theme-trigger').click()
    cy.get('.sheet:not([inert]) .editions button').eq(1).click()
    apply()
    cy.get('.chat-panel').should('have.attr', 'data-edition', 'jade')
    cy.reload()
    cy.get('.app-shell').should('have.attr', 'data-edition', 'custom')
    cy.get('.chat-button').should('have.attr', 'data-edition', 'jade')
    cy.get('.chat-button').click()
    cy.get('.theme-trigger').click()
    cy.get('.follow').click()
    apply()
    cy.get('.chat-panel').should('have.attr', 'data-edition', 'custom')
    cy.window().then((win) => {
      expect(win.localStorage.getItem('fanplanner_card_edition')).to.equal('#1463BD')
      expect(win.localStorage.getItem('fanplanner_chat_edition')).to.equal(null)
    })
  })
})
