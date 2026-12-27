import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import i18n from '@/i18n'
import BaseInput from '../BaseInput.vue'
import BaseSelect from '../BaseSelect.vue'
import BaseModal from '../BaseModal.vue'
import BottomSheet from '../BottomSheet.vue'

describe('form accessibility', () => {
  it('connects each field to its own label and validation message', () => {
    const form = mount({
      components: { BaseInput, BaseSelect },
      template: `<div>
        <BaseInput label="Description" model-value="" error="Required" />
        <BaseInput label="Place" model-value="" />
        <BaseSelect label="Type" id="kind" model-value="" :options="[]" />
      </div>`,
    }, { global: { plugins: [i18n] } })
    const fields = form.findAll('input, select')
    expect(new Set(fields.map(f => f.attributes('id'))).size).toBe(3)
    expect(form.get('select').attributes('id')).toBe('kind')
    form.findAll('label').forEach((label, i) => {
      expect(label.attributes('for')).toBe(fields[i]?.attributes('id'))
    })
    expect(form.get('input').attributes('aria-describedby')).toBe(form.get('[role="alert"]').attributes('id'))
    expect(fields[1]?.attributes('aria-describedby')).toBeUndefined()
    form.unmount()
  })

  it('labels the visibility control, keeps the password intact and forwards disabled', async () => {
    const field = mount(BaseInput, {
      props: { label: 'Passphrase', modelValue: 'example', type: 'password', revealable: true, autocomplete: 'off' },
      global: { plugins: [i18n] },
    })
    const button = field.get('button')
    const input = field.get('input')
    expect(input.attributes('autocomplete')).toBe('off')
    expect(button.attributes('aria-controls')).toBe(input.attributes('id'))
    expect(button.attributes('aria-label')).toContain('Passphrase')
    expect(input.attributes('type')).toBe('password')
    await button.trigger('click')
    expect(input.attributes('type')).toBe('text')
    expect(input.element.value).toBe('example')
    await field.setProps({ disabled: true })
    expect(input.element.disabled).toBe(true)
    expect(button.element.disabled).toBe(true)
    field.unmount()
  })

  it('dismisses only the topmost dialog and returns focus to the opener', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const wrapper = mount({
      components: { BaseModal, BottomSheet },
      data: () => ({ sheet: false, modal: false }),
      template: `<div>
        <button id="opener" @click="sheet = true">Open</button>
        <BottomSheet :is-open="sheet" title="Sheet" @close="sheet = false">
          <button id="nested" @click="modal = true">More</button>
        </BottomSheet>
        <BaseModal :is-open="modal" title="Modal" @close="modal = false" />
      </div>`,
    }, { attachTo: host, global: { plugins: [i18n] } })
    async function open(id: string) {
      const button = document.getElementById(id)!
      button.focus()
      button.click()
      await nextTick()
      await nextTick()
    }
    async function escape() {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
      await nextTick()
    }
    try {
      await open('opener')
      await open('nested')
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Modal')
      await escape()
      expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
      expect(document.activeElement?.id).toBe('nested')
      await escape()
      expect(document.querySelector('[role="dialog"]')).toBeNull()
      expect(document.activeElement?.id).toBe('opener')
    } finally {
      wrapper.unmount()
      host.remove()
    }
  })
})
