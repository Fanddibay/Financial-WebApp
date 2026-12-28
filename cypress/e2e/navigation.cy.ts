describe('MinFan and transaction shortcuts', () => {
  beforeEach(() => {
    cy.viewport(320, 568)
    cy.visit('/', {
      onBeforeLoad(win) {
        win.localStorage.setItem('fanplanner_language', 'id')
        win.localStorage.setItem('financial_tracker_profile', JSON.stringify({ name: 'Nara' }))
      },
    })
  })

  it('keeps one MinFan button in view, separate from navigation, after scrolling', () => {
    cy.get('.chat-button').should('have.length', 1).and('have.attr', 'aria-label', 'Tanya MinFan')
    cy.get('.chat-button').then(($chat) => {
      const initial = $chat[0].getBoundingClientRect()
      cy.get('main').should(($main) => {
        expect($main[0].getBoundingClientRect().bottom).to.be.lessThan(initial.top)
      })
      cy.get('main').scrollTo('bottom')
      cy.get('main .overview').should(($overview) => {
        expect($overview[0].getBoundingClientRect().bottom).to.be.lessThan(initial.top)
      })
      cy.get('.app-nav').should(($nav) => {
        const chat = $chat[0].getBoundingClientRect()
        expect(chat.bottom).to.equal(initial.bottom)
        expect(chat.bottom).to.be.within(460, 490)
        expect(chat.right).to.be.within(292, 320)
        const dock = $nav[0].getBoundingClientRect()
        expect(dock.top - chat.bottom).to.be.at.least(12)
        expect(dock.left + dock.width / 2).to.be.closeTo(160, 1)
      })
    })
    cy.get('.chat-button').click()
    cy.get('.chat-panel').should('be.visible').and('have.attr', 'role', 'dialog')
    cy.get('.chat-panel').should(($panel) => {
      const box = $panel[0].getBoundingClientRect()
      expect(box.height).to.be.lessThan(568 * 0.8)
      expect(box.bottom).to.be.lessThan(568)
    })
    cy.get('.app-shell').should('have.attr', 'inert')
    cy.get('.theme-trigger').should('not.exist')
    cy.get('body').type('{esc}')
    cy.get('.chat-panel').should('not.exist')
    cy.get('.chat-button').should('have.focus').and('have.attr', 'aria-expanded', 'false')
  })

  it('shows the recent transactions link above the MinFan row on a 390px phone', () => {
    cy.viewport(390, 844)
    cy.get('.recent .text-link').should(($link) => {
      const main = $link[0].closest('main')!
      expect($link[0].getBoundingClientRect().bottom).to.be.at.most(
        main.getBoundingClientRect().bottom,
      )
    })
  })

  it('keeps a draft when previewing Premium and dismissing the compact chat', () => {
    cy.viewport(390, 844)
    cy.get('.chat-button').click()
    cy.get('.composer textarea').type('Saldo bulan ini')
    cy.get('.chat-panel .usage').click()
    cy.get('.chat-panel').should('have.attr', 'inert')
    cy.get('.plan-comparison').should('be.visible')
    cy.get('.sheet .sheet-close').click()
    cy.get('.chat-panel').should('not.have.attr', 'inert')
    cy.get('.chat-veil').click(45, 60)
    cy.get('.chat-panel').should('not.exist')
    cy.get('.chat-button').click()
    cy.get('.composer textarea').should('have.value', 'Saldo bulan ini')
  })

  it('reserves a side gutter on short landscape screens and desktop', () => {
    for (const [width, height] of [
      [568, 320],
      [844, 390],
      [1051, 720],
      [1440, 900],
    ]) {
      cy.viewport(width, height)
      cy.get('.chat-button').should(($chat) => {
        const overview = $chat[0].ownerDocument.querySelector('.overview')!
        const button = $chat[0].getBoundingClientRect()
        expect(overview.getBoundingClientRect().right).to.be.lessThan(button.left)
        expect(button.right).to.be.lessThan(width)
        expect(button.bottom).to.be.lessThan(height)
      })
    }
  })

  it('keeps the raised add button usable on narrow phones and clears the entry screen', () => {
    cy.get('.app-nav').then(($nav) => {
      cy.get('.nav-create button')
        .should(($button) => {
          const rect = $button[0].getBoundingClientRect()
          expect(rect.top).to.be.lessThan($nav[0].getBoundingClientRect().top)
          expect(rect.width).to.be.at.least(44)
          expect(rect.height).to.be.at.least(44)
        })
        .click()
    })
    cy.contains('.method button', 'Isi formulir').click()
    cy.get('.app-nav').should('not.be.visible')
    cy.get('.chat-button').should('not.be.visible')
  })

  it('retains MinFan and the add shortcut at desktop widths', () => {
    cy.viewport(1051, 720)
    cy.get('.app-nav').contains('Laporan').click()
    cy.get('.chat-button').click()
    cy.get('.chat-panel .sheet-close').click()
    cy.get('.nav-create button').click()
    cy.get('.method button').should('have.length', 3)
  })
})
