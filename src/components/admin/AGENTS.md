# Admin customer views

- Customer details stay inside `/admin`, selected by `kunde` and `ansicht` search values; reuse customer actions across the product, wishes and profile sections. Why: a detail view can be reloaded and linked without another admin layout.
- Customer booking display is a read-only association through `bookingBelongsToCustomer`; use recorded ICCID/phone or unambiguous buyer identity and disclose the existing 200-row source limits. Why: the view must not silently reassign sales or claim complete historical totals.