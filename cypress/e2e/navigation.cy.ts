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
    cy.get('main').scrollTo('bottom')
    cy.get('.goal-empty button')
      .should('be.visible')
      .and(($action) => {
        const el = $action[0]
        const box = el.getBoundingClientRect()
        expect(
          el.contains(
            el.ownerDocument.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          ),
        ).to.equal(true)
      })
    cy.get('.app-nav').should(($nav) => {
      const chat = $nav[0].ownerDocument.querySelector('.chat-button')!.getBoundingClientRect()
      const dock = $nav[0].getBoundingClientRect()
      expect(chat.right).to.be.within(240, 320)
      expect(dock.top - chat.bottom).to.be.at.least(8)
      expect(dock.left + dock.width / 2).to.be.closeTo(160, 1)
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

  it('floats a single icon over the scrolling page without a reserved row or badge', () => {
    cy.viewport(319, 654)
    cy.get('.planner-links a')
      .last()
      .should(($link) => {
        const link = $link[0]
        const doc = link.ownerDocument
        const chat = doc.querySelector('.chat-button')!
        expect(chat.textContent?.trim()).to.equal('')
        expect(chat.querySelectorAll('svg')).to.have.length(1)
        expect(chat.querySelector('span')).to.be.null
        const main = doc.querySelector('main')!.getBoundingClientRect()
        const dock = doc.querySelector('.app-nav')!.getBoundingClientRect()
        const button = chat.getBoundingClientRect()
        expect(main.bottom).to.be.closeTo(dock.top, 1)
        expect(main.bottom).to.be.greaterThan(button.bottom)
        const box = link.getBoundingClientRect()
        const beside = doc.elementFromPoint(48, button.top + button.height / 2)
        expect(beside?.closest('.planner-links')).to.exist
        expect(
          link.contains(doc.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
        ).to.equal(true)
        const label = link.querySelector('strong')!.getBoundingClientRect()
        const icon = chat.querySelector('svg')!.getBoundingClientRect()
        expect(
          label.right <= icon.left || label.bottom <= icon.top || label.top >= icon.bottom,
        ).to.equal(true)
      })
    cy.get('.planner-links a').last().click()
    cy.location('pathname').should('eq', '/calendar')
  })

  it('shows the entire debt message and a transparent launcher on a 319px phone', () => {
    cy.viewport(319, 654)
    cy.visit('/debts')
    cy.get('.plan-empty').should('exist')
    cy.get('.chat-button').should(($button) => {
      const button = $button[0]
      const doc = button.ownerDocument
      const chat = button.getBoundingClientRect()
      const style = doc.defaultView!.getComputedStyle(button)
      expect(style.position).to.equal('fixed')
      expect(style.backgroundColor).to.equal('rgba(0, 0, 0, 0)')
      expect(style.backgroundImage).to.equal('none')
      expect(style.boxShadow).to.equal('none')
      expect(doc.defaultView!.getComputedStyle(button, '::before').content).to.equal('none')
      expect(chat.width).to.be.at.least(44)
      expect(chat.height).to.be.at.least(44)
      const card = doc.querySelector('.plan-empty')!.getBoundingClientRect()
      expect(card.bottom).to.be.at.most(doc.querySelector('main')!.getBoundingClientRect().bottom)
      expect(doc.querySelector('.plan-empty p')!.getBoundingClientRect().bottom).to.be.lessThan(
        chat.top,
      )
      expect(chat.bottom).to.be.at.most(doc.querySelector('.app-nav')!.getBoundingClientRect().top)
      const add = doc.querySelector('.nav-create button')!.getBoundingClientRect()
      expect(add.right).to.be.lessThan(chat.left)
    })
    cy.get('main').scrollTo('bottom', { ensureScrollable: false })
    cy.get('.plan-empty p').should(($card) => {
      const chat = $card[0].ownerDocument.querySelector('.chat-button')!
      expect($card[0].getBoundingClientRect().bottom).to.be.lessThan(
        chat.getBoundingClientRect().top,
      )
    })
    cy.get('.chat-button').click()
    cy.get('.chat-panel').should('be.visible')
  })

  it('leaves the last column of dates tappable on small screens', () => {
    cy.viewport(320, 568)
    cy.visit('/calendar')
    cy.get('.day-grid button').should(($days) => {
      const doc = $days[0].ownerDocument
      const chat = doc.querySelector('.chat-button')!
      const main = doc.querySelector('main')!.getBoundingClientRect()
      const dates = Array.from($days, (day) => day.getBoundingClientRect()).filter(
        (r) => r.right > 280 && r.top + r.height / 2 < main.bottom,
      )
      expect(dates).to.have.length.greaterThan(0)
      for (const date of dates) {
        const target = doc.elementFromPoint(date.x + date.width / 2, date.y + date.height / 2)
        expect(chat.contains(target)).to.equal(false)
      }
    })
  })

  it('keeps the recent transactions link visible and tappable on a 390px phone', () => {
    cy.viewport(390, 844)
    cy.get('.recent .text-link').should(($link) => {
      const main = $link[0].closest('main')!
      expect($link[0].getBoundingClientRect().bottom).to.be.at.most(
        main.getBoundingClientRect().bottom,
      )
    })
    cy.get('.recent .text-link').click()
    cy.location('pathname').should('eq', '/transactions')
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
