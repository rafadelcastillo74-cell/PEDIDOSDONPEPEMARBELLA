# Security Specification — Central de Pedidos

## 1. Data Invariants
1. **Strict Membership & Role Authority**: Only accounts provisioned by an administrator (or the primary admin `rafamalmo74@gmail.com` with `email_verified == true`) can read or create orders. Users cannot self-assign `role: "admin"` or `active: true`.
2. **Primary Admin Protection**: The primary admin account (`isPrimary == true`) cannot be demoted, deactivated, or deleted by any user, including secondary admins.
3. **Standard User Read/Create-Only on Orders**: Standard users (`role == "user"`) can read all orders (to avoid duplicate requests) and create new items in `pendiente` state with server-enforced timestamps (`request.time`). Standard users can NEVER update, confirm, edit dates, or delete any order item (even their own).
4. **Admin-Only Confirmation & Editing**: Only active admins (`isAdmin()`) can confirm orders (`status: "pedido"`), mark as received (`status: "recibido"`), edit item details, adjust `requestedAt` / `orderedAt` dates, or delete items.
5. **No Ghost Fields & Strict Bounds**: All documents enforce `hasAll` + `hasOnly`, regex ID validation, string length limits matching `firebase-blueprint.json`, and immutable `createdAt` / `requestedByUid`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/orders`**: `auth = null` -> `get` or `list` `/orders` -> DENIED.
2. **Unauthenticated write on `/orders`**: `auth = null` -> `create` `/orders/o1` -> DENIED.
3. **Standard user attempting self-promotion**: `role = "user"` -> `update` `/users/{ownUid}` with `{ role: "admin" }` -> DENIED.
4. **Standard user listing `/users` PII**: `role = "user"` -> `list` `/users` -> DENIED.
5. **Standard user updating own order**: `role = "user"` -> `update` `/orders/o1` changing `quantity` -> DENIED.
6. **Standard user confirming order**: `role = "user"` -> `update` `/orders/o1` setting `status: "pedido"` -> DENIED.
7. **Standard user deleting order**: `role = "user"` -> `delete` `/orders/o1` -> DENIED.
8. **Standard user forging pre-confirmed order on create**: `role = "user"` -> `create` `/orders/o2` with `status: "pedido"` -> DENIED.
9. **Standard user forging backdated `requestedAt` on create**: `role = "user"` -> `create` `/orders/o3` with `requestedAt != request.time` -> DENIED.
10. **Shadow/ghost field injection**: any user -> `create` `/orders/o4` with extra `{ isVerified: true }` -> DENIED.
11. **Email spoofing without verification**: `auth = { token: { email: "rafamalmo74@gmail.com", email_verified: false } }` -> write/read -> DENIED.
12. **Secondary admin demoting primary admin**: secondary admin -> `update` `/users/{primaryUid}` with `{ role: "user" }` or `delete` -> DENIED.
