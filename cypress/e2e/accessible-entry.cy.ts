describe('Mobile profile and assisted transaction entry', () => {
  beforeEach(() => {
    cy.viewport(360, 740)
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem('fanplanner_language', 'id')
        win.localStorage.setItem('financial_tracker_profile', JSON.stringify({ name: 'Nara' }))
      },
    })
  })

  it('keeps preferences on the profile and returns focus after editing', () => {
    cy.get('.header-avatar').click()
    cy.get('.profile-page .segments').should('not.exist')
    cy.get('.identity .edit').click()
    cy.get('#profile-name').should('have.focus').clear()
    cy.get('.edit-box [type=submit]').should('be.disabled')
    cy.get('#profile-name').type('Dara{esc}')
    cy.get('.identity .edit').should('have.focus')
    cy.get('.identity').should('contain.text', 'Nara')
    cy.get('.language select').select('en')
    cy.get('html').should('have.attr', 'lang', 'en')
    cy.get('#backup-import').focus().click()
    cy.get('.app-shell').should('have.attr', 'inert')
    cy.get('.sheet-close').click()
    cy.get('.app-shell').should('not.have.attr', 'inert')
    cy.get('#backup-import').should('have.focus')
  })

  it('validates the text, preserves the sentence and saves the reviewed amount once', () => {
    cy.get('.nav-create button').click()
    cy.contains('.method button', 'Ketik transaksi').click()
    cy.get('#entry-text').type('Gaji masuk')
    cy.get('.text-actions button').last().click()
    cy.get('#entry-text').should('have.attr', 'aria-invalid', 'true')
    cy.get('#entry-text').type(' 1,5 juta')
    cy.get('.detected').should('contain.text', '1.500.000')
    cy.get('.text-actions button').last().click()
    cy.get('.text-review').should('contain.text', '1.500.000')
    cy.get('.change-text').click()
    cy.get('#entry-text').should('have.value', 'Gaji masuk 1,5 juta')
    cy.get('.text-actions button').last().click()
    cy.get('.text-actions button')
      .last()
      .then(($button) => {
        $button[0].click()
        $button[0].click()
      })
    cy.get('#entry-text').should('not.exist')
    cy.get('.text-review').should('not.exist')
    cy.window().should((win) => {
      const entries = JSON.parse(win.localStorage.getItem('financial_tracker_transactions') || '[]')
      expect(entries).to.have.length(1)
      expect(entries[0]).to.include({ type: 'income', amount: 1500000 })
      expect(JSON.parse(win.localStorage.getItem('financial_tracker_usage')!)).to.include({
        textInputs: 1,
      })
    })
  })

  it('keeps both photo actions available after an unsupported receipt', () => {
    cy.get('.nav-create button').click()
    cy.contains('.method button', 'Pindai struk').focus().click()
    cy.get('#file-upload').selectFile(
      { contents: Cypress.Buffer.from('invalid'), fileName: 'foto.heic', mimeType: 'image/heic' },
      { force: true },
    )
    cy.get('[role=alert]').should('contain.text', 'HEIC')
    cy.get('.pick').should('have.length', 2).first().should('have.focus')
    cy.get('.scan-result').should('not.exist')
    cy.get('.sheet:not([inert]) .sheet-close').click()
    cy.contains('.method button', 'Pindai struk').should('have.focus')
  })
})
