describe('Fanplanner local ledger', () => {
  const save = '.entry-actions [type=submit]'
  const amount = '.amount-face input'
  const description = '.transaction-form .description-input'

  beforeEach(() => {
    cy.viewport(390, 844)
    cy.visit('/transactions/new', {
      onBeforeLoad(win) {
        win.localStorage.setItem('fanplanner_language', 'id')
      },
    })
    cy.get('.transaction-form').should('be.visible')
  })

  it('keeps the rupiah keypad reachable and rejects numbers outside the safe integer range', () => {
    cy.viewport(360, 740)
    const keys = '.keypad button'
    cy.get(keys)
      .should('have.length', 12)
      .each(($key) => {
        const rect = $key[0].getBoundingClientRect()
        expect(rect.height).to.be.at.least(44)
        expect(rect.bottom).to.be.at.most(740)
      })
    cy.contains(keys, /^2$/).click()
    cy.contains(keys, /^5$/).click()
    cy.contains(keys, '000').click()
    cy.get(amount).should('have.value', '25.000')
    cy.get(keys).last().click()
    cy.get(amount).should('have.value', '2.500')
    cy.get('.reset').click()
    cy.get(amount).should('have.value', '').type('9007199254740991')
    cy.get(keys).not(':last').should('be.disabled')
    cy.get(keys).last().click()
    cy.get(amount).should('have.value', '900.719.925.474.099')
    cy.viewport(1280, 800)
    cy.get('.keypad').should('not.be.visible')
    cy.get(amount).should('have.value', '900.719.925.474.099')
  })

  it('only copies a suggested description after opting in and keeps the new date and amount', () => {
    cy.contains('button', 'Pemasukan').click()
    cy.get('.steps button').first().click()
    cy.get(description).type('Gaji kantor')
    cy.get(save).click()
    cy.location('pathname').should('eq', '/')
    cy.visit('/transactions/new')
    cy.contains('button', 'Pemasukan').click()
    cy.get('.steps button').eq(1).click()
    cy.get('.date-row > button').last().click()
    cy.get('.suggestion').should('not.exist')
    cy.get('.balance').click()
    cy.contains('.suggestion', 'Gaji kantor').click()
    cy.get(description).should('have.value', 'Gaji kantor')
    cy.get(amount).should('have.value', '500.000')
    cy.get('.date-row > button').last().should('have.attr', 'aria-pressed', 'true')
    cy.get(save).click()
    cy.location('pathname').should('eq', '/')
  })

  it('keeps a new income and its category after reload', () => {
    cy.contains('button', 'Pemasukan').click()
    cy.get(description).type('Uang masuk')
    cy.get(amount).type('100000').should('have.value', '100.000')
    cy.get(save).click()
    cy.window().should((win) => {
      const rows = JSON.parse(win.localStorage.getItem('financial_tracker_transactions') ?? '[]')
      expect(rows).to.have.length(1)
      expect(rows[0]).to.include({ type: 'income', amount: 100000, category: 'Gaji' })
    })
    cy.location('pathname').should('eq', '/')
    cy.reload()
    cy.visit('/transactions')
    cy.contains('Uang masuk')
  })

  it('validates the last row and saves it with the queued income exactly once', () => {
    cy.contains('button', 'Pemasukan').click()
    cy.get(description).type('Gaji')
    cy.get('.steps button').first().click()
    cy.contains('button', 'Tambah lagi').click()
    cy.get('.pending article').should('have.length', 1)
    cy.get('.steps button').eq(1).click()
    cy.get(save).click()
    cy.get(description).should('have.attr', 'aria-invalid', 'true').type('Makan siang')
    cy.get('.date-row button').eq(1).click()
    cy.get(save).then(([button]) => {
      button.click()
      button.click()
    })
    cy.location('pathname').should('eq', '/')
    cy.window().should((win) => {
      const rows = JSON.parse(win.localStorage.getItem('financial_tracker_transactions') ?? '[]')
      expect(rows).to.have.length(2)
      expect(rows[0]).to.include({ type: 'income', amount: 100000 })
      expect(rows[1]).to.include({ type: 'expense', amount: 25000, description: 'Makan siang' })
      expect(rows[1].date < rows[0].date).to.equal(true)
      expect(JSON.parse(win.localStorage.getItem('financial_tracker_usage')!).manualForms).to.equal(
        2,
      )
    })
  })

  it('keeps a draft intact after canceling a duplicate or leaving the form', () => {
    cy.contains('button', 'Pemasukan').click()
    cy.get(amount).type('120000')
    cy.get(description).type('Bonus')
    cy.contains('button', 'Tambah lagi').click()
    cy.contains('button', 'Pemasukan').click()
    cy.get(amount).type('120000')
    cy.get(description).type('Bonus')
    cy.get(save).click()
    cy.contains('button', 'Periksa lagi').click()
    cy.get('.page-heading button').first().click()
    cy.contains('button', 'Lanjut Edit').click()
    cy.get(description).should('have.value', 'Bonus')
    cy.get('.pending article').should('have.length', 1)
    cy.window().should((win) => {
      expect(
        JSON.parse(win.localStorage.getItem('financial_tracker_transactions') ?? '[]'),
      ).to.have.length(0)
    })
  })
})

describe('Fanplanner mobile navigation', () => {
  beforeEach(() => {
    cy.viewport(360, 740)
    cy.visit('/')
    cy.get('.daily').should('exist')
    cy.window().then((win) => {
      win.localStorage.setItem('fanplanner_language', 'id')
      const now = new Date()
      const date = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-')
      win.localStorage.setItem(
        'financial_tracker_profile',
        JSON.stringify({ name: 'Demo', showBalance: true }),
      )
      const rows = ['Makanan', 'Belanja'].map((category, i) => ({
        id: 'expense-' + i,
        description: 'Item ' + i,
        amount: 25000,
        category,
        type: 'expense',
        date,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        pocketId: 'main-pocket',
      }))
      win.localStorage.setItem('financial_tracker_transactions', JSON.stringify(rows))
    })
    cy.reload()
  })

  it('opens only the requested report category and keeps it out of the URL', () => {
    cy.get('.daily').should('contain.text', '50.000')
    cy.contains('.quick button', 'Laporan').click()
    cy.contains('.segments button', '7 hari').click()
    cy.contains('.segments button', 'Pengeluaran').click()
    cy.contains('button', 'Makanan').click()
    cy.location('search').should('include', 'last7days').and('not.include', 'Makanan')
    cy.get('.tx-row').should('have.length', 1).and('contain.text', 'Item 0')
    cy.get('.tx-row button').click()
    cy.get('[role=dialog]').should('contain.text', 'Item 0')
    cy.get('body').type('{esc}')
    cy.get('.filter-trigger').click()
    cy.contains('[role=dialog] button', 'Atur ulang').click()
    cy.get('.tx-row').should('have.length', 2)
  })

  it('drills into a chart day and restores both selections when going back', () => {
    cy.visit('/dashboard')
    cy.contains('.segments button', '7 hari').click()
    cy.get('.flows button').last().click()
    cy.get('.plot button').should('have.length', 7).last().click()
    cy.get('.statement .reset').scrollIntoView().should('be.visible')
    cy.contains('.open-list', 'Lihat pengeluaran').click()
    cy.location('search').should('include', 'period=custom').and('include', 'type=expense')
    cy.get('.tx-row').should('have.length', 2)
    cy.get('.to-report').should('have.attr', 'aria-label', 'Kembali ke laporan')
    cy.get('.to-report').click()
    cy.get('.plot button').last().should('have.attr', 'aria-pressed', 'true')
    cy.get('.flows button').last().should('have.attr', 'aria-pressed', 'true')
    cy.get('.statement .reset').click()
    cy.get('.plot button[aria-pressed=true]').should('not.exist')
  })

  it('combines nominal search with a confirmed category and masks history amounts', () => {
    cy.visit('/transactions')
    cy.get('.search input').type('Rp 25.000')
    cy.get('.tx-row').should('have.length', 2)
    cy.get('.filter-trigger').click()
    cy.contains('[role=dialog] button', 'Makanan').click()
    cy.contains('[role=dialog] button', 'Lihat hasil (1)').should('be.visible')
    cy.get('body').type('{esc}')
    cy.get('.tx-row').should('have.length', 2)
    cy.get('.filter-trigger').click()
    cy.contains('[role=dialog] button', 'Makanan').click()
    cy.contains('[role=dialog] button', 'Lihat hasil (1)').click()
    cy.get('.tx-row').should('have.length', 1).and('contain.text', 'Item 0')
    cy.get('.chips button').click()
    cy.get('.tx-row').should('have.length', 2)
    cy.get('.search input').clear()
    cy.get('.ledger-head button').first().click()
    cy.get('.history-day').should('not.contain.text', '25.000').and('not.contain.text', '50.000')
    cy.get('.ledger-head button').last().click()
    cy.get('[role=dialog]').should('contain.text', '2 transaksi').and('contain.text', 'nominal lengkap')
  })

  it('previews and saves one pocket transfer even on a double tap, then masks balances', () => {
    cy.window().then((win) => {
      const rows = JSON.parse(win.localStorage.getItem('financial_tracker_transactions')!)
      rows[0].type = 'income'
      rows[0].amount = 125000
      win.localStorage.setItem('financial_tracker_transactions', JSON.stringify(rows))
    })
    cy.visit('/pockets')
    cy.get('.create-fund').click()
    cy.get('.sheet-body input').first().type('Transportasi')
    cy.get('.tones button').eq(2).click()
    cy.get('.sheet-footer button').last().click()
    cy.get('.wallet-tile').should('have.length', 2)
    cy.get('.toast-copy').should('contain.text', 'Transportasi')
    cy.get('.quick-move').click()
    cy.get('.destination').click()
    cy.get('.touch-choice button').first().click()
    cy.get('.after').should('contain.text', '75.000').and('contain.text', '25.000')
    cy.get('.sheet-footer button').last().then((button) => {
      button[0].click()
      button[0].click()
    })
    cy.get('[role=dialog]').should('not.exist')
    cy.reload()
    cy.get('.wallet-tile').first().should('contain.text', '75.000')
    cy.get('.wallet-tile').last().should('contain.text', '25.000')
    cy.get('.balance-toggle').click()
    cy.get('.accounts-list').should('not.contain.text', '75.000')
    cy.get('.quick-move').click()
    cy.get('.move-panel').should('not.contain.text', '75.000').and('not.contain.text', '25.000')
    cy.get('.destination').click()
    cy.get('.touch-choice').should('not.exist')
    cy.get('.after').should('not.contain.text', '75.000').and('not.contain.text', '25.000')
  })

  it('applies an avatar only after confirmation and can restore initials', () => {
    cy.visit('/profile')
    cy.get('.portrait').focus().click()
    cy.get('.heads button').first().click()
    cy.get('.backdrop-tones button').eq(2).click()
    cy.get('.sheet-footer button').last().click()
    cy.get('.portrait').should('have.focus')
    cy.reload()
    cy.get('.portrait img').should('be.visible')
    cy.get('.portrait').click()
    cy.get('.backdrop-tones button').eq(2).should('have.attr', 'aria-pressed', 'true')
    cy.get('.photo-buttons button').last().click()
    cy.get('.sheet-footer button').first().click()
    cy.get('.portrait img').should('be.visible')
    cy.get('.portrait').click()
    cy.get('.photo-buttons button').last().click()
    cy.get('.sheet-footer button').last().click()
    cy.get('.portrait img').should('not.exist')
    cy.get('.portrait').should('contain.text', 'D')
  })

  it('hides cashflow together with the pocket balance', () => {
    cy.visit('/pockets/main-pocket')
    cy.get('.wallet-detail > .wallet-flow').should('contain.text', '50.000')
    cy.get('.wallet-detail').find('button').last().click()
    cy.get('.wallet-flow').should('not.exist')
    cy.get('.tx-row').should('not.contain.text', '25.000')
  })

  it('preserves the split draft when the nested keypad is dismissed', () => {
    cy.get('.quick button').first().click()
    cy.get('.split-body .segments').should('not.exist')
    cy.get('.choose-method').click()
    cy.contains('.split-option', 'Per item').click()
    cy.get('.profile input').type('Dara')
    cy.contains('.bill-next button', 'Isi pesanan').click()
    cy.get('.line-name').type('Roti')
    cy.get('.fees input').should('not.exist')
    cy.get('.split-person .cash-input input').type('12500')
    cy.get('.split-person .cash-input button').click()
    cy.get('.amount-editor .steps button').first().click()
    cy.get('body').type('{esc}')
    cy.get('.amount-editor').should('not.exist')
    cy.get('.split-person .cash-input input').should('have.value', '12.500')
    cy.get('.qty-step button').last().click()
    cy.get('.sheet-footer').should('contain.text', '25.000')
    cy.get('.qty-step button').first().click()
    cy.get('.sheet-footer').should('contain.text', '12.500')
  })

  it('keeps item owners and shared orders when editing compact rows and adding optional fees', () => {
    cy.get('.quick button').first().click()
    cy.get('.choose-method').click()
    cy.contains('.split-option', 'Per item').click()
    cy.get('.profile input').type('Dara')
    cy.contains('.bill-next button', 'Isi pesanan').click()
    cy.get('.line-name').type('Pizza')
    cy.get('.line .cash-input input').type('60000')
    cy.get('.shared').click()
    cy.get('.split-person').last().contains('Tambah item').click()
    cy.get('.order-summary').should('contain.text', 'Pizza').and('contain.text', 'Bersama')
    cy.get('.line-name').type('Es teh')
    cy.get('.line .cash-input input').type('5000')
    cy.get('.order-summary').click()
    cy.get('.line-name').should('have.value', 'Pizza')
    cy.get('.shared').should('have.attr', 'aria-pressed', 'true')
    cy.get('.line .cash-input input').clear().type('50000')
    cy.get('.bill-next').should('contain.text', '55.000')
    cy.get('.fees-toggle').click()
    cy.get('.fees input[type=number]').first().clear().type('10')
    cy.get('.fees .cash-input input').type('60500')
    cy.get('.bill-next button').last().should('be.disabled')
    cy.get('.fees .cash-input input').clear().type('5500')
    cy.get('.bill-next button').last().click()
    cy.get('.person-row').first().should('contain.text', '25.000')
    cy.get('.person-row').last().should('contain.text', '30.000')
    cy.get('.person-row').last().find('summary').click()
    cy.get('.person-row').last().should('contain.text', 'Es teh')
    cy.get('.bill-next button').first().click()
    cy.get('.line-name').should('have.value', 'Pizza')
    cy.get('.fees .cash-input input').should('have.value', '5.500')
  })

  it('retains amounts across back and method changes and blocks an unbalanced split', () => {
    cy.viewport(320, 694)
    cy.get('.quick button').first().click()
    cy.get('.big-money input').type('75000')
    cy.get('.profile input').type('Ari')
    cy.get('.choose-method').click()
    cy.contains('.split-option', 'Atur nominal').click()
    cy.get('.bill-next button').click()
    cy.get('.custom-amount input').first().type('75001')
    cy.get('.bill-next button').last().should('be.disabled')
    cy.get('.bill-next').should('contain.text', 'Lebih')
    cy.get('.custom-amount input').first().clear().type('20000')
    cy.get('.custom-amount').last().contains('Isi sisa').click()
    cy.get('.custom-amount input').last().should('have.value', '55.000')
    cy.get('.bill-next button').first().click()
    cy.get('.choose-method').click()
    cy.contains('.split-option', 'Bagi rata').click()
    cy.get('.profile').first().should('contain.text', '37.500')
    cy.get('.choose-method').click()
    cy.contains('.split-option', 'Atur nominal').click()
    cy.get('.bill-next button').click()
    cy.get('.custom-amount input').last().should('have.value', '55.000')
    cy.get('.bill-next button').last().click()
    cy.get('.wallet').should('be.visible')
    cy.get('.overdraft').should('contain.text', '−Rp 70.000')
    cy.get('.bill-next button').last().should('be.enabled')
  })

  it('saves my share at zero balance and offsets two incomes once, even after reload', () => {
    cy.window().then((win) => win.localStorage.setItem('financial_tracker_transactions', '[]'))
    cy.reload()
    cy.get('.quick button').first().click()
    cy.get('.big-money input').type('100000')
    cy.get('.profile input').type('Ari')
    cy.get('.bill-next button').click()
    cy.get('.overdraft').should('contain.text', '−Rp 50.000').and('contain.text', 'Pemasukan')
    cy.contains('.bill-next button', 'Simpan patungan').click()
    cy.contains('.bill-next button', 'Selesai').click()
    cy.get('.balance-body .total').should('contain.text', 'Rp -50.000')
    for (const [amount, label, result] of [
      ['20000', 'Sisa minus', 'Rp -30.000'],
      ['45000', 'Minus tertutup', 'Rp 15.000'],
    ] as const) {
      cy.visit('/transactions/new')
      cy.contains('button', 'Pemasukan').click()
      cy.get('.amount-face input').type(amount)
      cy.get('.transaction-form .balance').should('contain.text', label).and('contain.text', result)
      cy.get('.transaction-form .description-input').type('Gaji')
      cy.get('.entry-actions [type=submit]').click()
      cy.location('pathname').should('eq', '/')
      cy.reload()
      cy.get('.balance-body .total').should('contain.text', result)
    }
    cy.window().should((win) => {
      const rows = JSON.parse(win.localStorage.getItem('financial_tracker_transactions')!)
      expect(rows).to.have.length(3)
      expect(rows[0]).to.include({ type: 'expense', amount: 50000, referenceType: 'split' })
      expect(rows[1]).to.include({ type: 'income', amount: 20000 })
      expect(rows[2]).to.include({ type: 'income', amount: 45000 })
    })
  })

  it('splits odd rupiah, prevents duplicate saves and tracks payments independently', () => {
    cy.window().then((win) => {
      const key = 'financial_tracker_transactions'
      const rows = JSON.parse(win.localStorage.getItem(key)!)
      rows.push({ ...rows[0], id: 'paid', type: 'income', amount: 200000 })
      win.localStorage.setItem(key, JSON.stringify(rows))
    })
    cy.reload()
    cy.get('.quick button').first().click()
    cy.get('.big-money input').type('100000')
    cy.get('.profile input').type('Kamu')
    cy.get('.bill-next button').should('be.disabled')
    cy.get('.profile input').clear().type('Dara')
    cy.contains('button', 'Tambah orang').click()
    cy.get('.profile input').last().type('Ian')
    cy.get('.bill-next button').click()
    cy.contains('.bill-next button', 'Simpan patungan').then(($el) => {
      $el[0]!.click()
      $el[0]!.click()
    })
    cy.contains('.bill-next button', 'Pantau pembayaran').click()
    cy.get('.bill-ticket').should('contain.text', '66.667')
    cy.get('[aria-label="Tandai lunas Dara"]').click()
    cy.reload()
    cy.get('.bill-ticket').should('contain.text', '33.333')
    cy.get('[aria-label^="Batalkan"][aria-label$="Dara"]').click()
    cy.get('.bill-ticket').should('contain.text', '66.667')
    cy.window().should((win) => {
      const rows = JSON.parse(win.localStorage.getItem('financial_tracker_transactions')!)
      expect(rows).to.have.length(4)
      expect(rows[3]).to.include({ amount: 33333, referenceType: 'split' })
      expect(JSON.parse(win.localStorage.getItem('financial_tracker_splits')!)).to.have.length(1)
    })
  })
})
