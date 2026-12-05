# Admin customer views

- Customer credit is an admin-only absolute EUR-cent balance on the customer row, set through an authenticated admin action; never deduct it or treat it as a payment automatically. Why: this is a manual owner record, not checkout funds.

- Customer details stay inside `/admin`, selected by `kunde` and `ansicht` search values; reuse customer actions across the product, wishes and profile sections. Why: a detail view can be reloaded and linked without another admin layout.
- Customer number selection uses the dashboard's live active numbers and the existing customer-entry action; copy phone, type and expiry without buying or changing a provider number. Why: allocation is an owner record, not another paid purchase.
- Customer booking display is a read-only association through `bookingBelongsToCustomer`; use recorded ICCID/phone or unambiguous buyer identity and disclose the existing 200-row source limits. Why: the view must not silently reassign sales or claim complete historical totals.