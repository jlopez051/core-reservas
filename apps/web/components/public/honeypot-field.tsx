/**
 * Honeypot field for `POST /api/public/tenants/:slug/bookings`'s `website`
 * field (Hito 8, Fase 2/3). Must stay indistinguishable from "not present"
 * to a human, and effectively invisible/untabbable to anyone using the
 * page normally — see `08d` section 8.2's exact spec, itself translating
 * `08c`'s requirement ("sin label visible, aria-hidden, fuera del orden de
 * tabulación").
 *
 * Deliberately NOT `display: none` (some bots skip hidden inputs entirely,
 * defeating the trap) and NOT bare `opacity: 0` (can still receive Tab
 * focus without more work) — clip-based hiding keeps the field genuinely
 * present in the DOM/tab order-adjacent sense while requiring an explicit
 * `tabIndex={-1}` to actually remove it from keyboard navigation.
 *
 * `name` is deliberately NOT `"website"` in the DOM — `apps/api`'s schema
 * only cares about the JSON body key sent on submit (this component's
 * parent controls that when building the `fetch` payload), so the `<input>`
 * itself can use a name unlikely to trigger a password manager/autofill
 * "helpfully" filling it in on the human's behalf (`08d` section 8.2's
 * explicit autofill-avoidance note).
 */
export function HoneypotField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="text"
      name="hp_confirm_details"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      style={{
        position: "absolute",
        width: "1px",
        height: "1px",
        overflow: "hidden",
        clipPath: "inset(50%)",
        whiteSpace: "nowrap",
      }}
    />
  );
}
