import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { Alert, Badge, Button, Card, Input, Modal, Skeleton, Toast } from '../components/ui'

function validateRestaurantField(field, value) {
  const text = value.trim()
  if (field === 'name') {
    if (!text) return 'Restaurant name is required.'
    if (text.length > 120) return 'Restaurant name must be 120 characters or fewer.'
  }
  if (field === 'contact_phone') {
    if (!/^[0-9]{11}$/.test(value)) return 'Enter exactly 11 digits. Letters, spaces, and symbols are not allowed.'
  }
  if (field === 'contact_email') {
    if (!text) return 'Contact email is required.'
    if (text.length > 255) return 'Contact email must be 255 characters or fewer.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return 'Enter a valid email address.'
  }
  if (field === 'address') {
    if (!text) return 'Address is required.'
    if (text.length > 2000) return 'Address must be 2000 characters or fewer.'
  }
  return ''
}

function validateRestaurantFields(values) {
  return Object.fromEntries(
    ['name', 'contact_phone', 'contact_email', 'address']
      .map((field) => [field, validateRestaurantField(field, values[field])])
      .filter(([, message]) => message),
  )
}

function fieldErrorsFromResponse(message) {
  const text = message.toLowerCase()
  if (text.includes('name')) return { name: message }
  if (text.includes('email')) return { contact_email: message }
  if (text.includes('phone')) return { contact_phone: message }
  if (text.includes('address')) return { address: message }
  return null
}

export default function Restaurants() {
  const [restaurants, setRestaurants] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [createError, setCreateError] = useState('')
  const [editError, setEditError] = useState('')
  const [createFieldErrors, setCreateFieldErrors] = useState({})
  const [editFieldErrors, setEditFieldErrors] = useState({})
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('created_desc')
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [editTarget, setEditTarget] = useState(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editContactPhone, setEditContactPhone] = useState('')
  const [editContactEmail, setEditContactEmail] = useState('')
  const [editStatus, setEditStatus] = useState('active')
  const [saving, setSaving] = useState(false)
  const [subscriptionSaving, setSubscriptionSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deactivateTarget, setDeactivateTarget] = useState(null)
  const navigate = useNavigate()

  const updateFormField = (field, value, setValue, setFieldErrors) => {
    setValue(value)
    setFieldErrors((current) => {
      if (!current[field]) return current
      const message = validateRestaurantField(field, value)
      const next = { ...current }
      if (message) next[field] = message
      else delete next[field]
      return next
    })
  }

  const validateFormField = (field, value, setFieldErrors) => {
    const message = validateRestaurantField(field, value)
    setFieldErrors((current) => {
      const next = { ...current }
      if (message) next[field] = message
      else delete next[field]
      return next
    })
  }

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/restaurants', {
        params: { search: search.trim() || undefined, subscription: status, sort },
      })
      setRestaurants(Array.isArray(data) ? data : data.restaurants || [])
    }
    catch (requestError) { setError(requestError.response?.data?.error || 'Unable to load restaurants.') }
    finally { setLoading(false) }
  }
  useEffect(() => {
    load()
  }, [search, status, sort])

  const filtered = useMemo(() => restaurants.filter((restaurant) => {
    const code = restaurant.code || restaurant.restaurant_code || ''
    const matchesSearch = `${restaurant.name || ''} ${code}`.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = status === 'all' || (restaurant.subscription_status || 'active') === status
    return matchesSearch && matchesStatus
  }), [restaurants, search, status])

  const addRestaurant = async (event) => {
    event.preventDefault()
    const validationErrors = validateRestaurantFields({ name, contact_phone: contactPhone, contact_email: contactEmail, address })
    setCreateFieldErrors(validationErrors)
    if (Object.keys(validationErrors).length) return
    setSaving(true)
    setCreateError('')
    try {
      const { data } = await api.post('/restaurants', {
        name: name.trim(),
        description: description.trim() || null,
        address: address.trim() || null,
        contact_phone: contactPhone,
        contact_email: contactEmail.trim(),
      })
      setSuccess(`Restaurant ${data.restaurant_code || data.code} created successfully.`)
      setName('')
      setDescription('')
      setAddress('')
      setContactPhone('')
      setContactEmail('')
      setAddOpen(false)
      await load()
    } catch (requestError) {
      const message = requestError.response?.data?.error || 'Unable to create restaurant.'
      const fieldErrors = fieldErrorsFromResponse(message)
      if (fieldErrors) setCreateFieldErrors(fieldErrors)
      else setCreateError(message)
    }
    finally { setSaving(false) }
  }

  const openEdit = (restaurant) => {
    setEditError('')
    setEditFieldErrors({})
    setEditTarget(restaurant)
    setEditName(restaurant.name || restaurant.restaurant_name || '')
    setEditDescription(restaurant.description || '')
    setEditAddress(restaurant.address || '')
    setEditContactPhone(restaurant.contact_phone || '')
    setEditContactEmail(restaurant.contact_email || '')
    setEditStatus(restaurant.status || 'active')
  }

  const editRestaurant = async (event) => {
    event.preventDefault()
    const validationErrors = validateRestaurantFields({
      name: editName,
      contact_phone: editContactPhone,
      contact_email: editContactEmail,
      address: editAddress,
    })
    setEditFieldErrors(validationErrors)
    if (Object.keys(validationErrors).length) return
    const code = editTarget.code || editTarget.restaurant_code
    setSaving(true)
    setEditError('')
    setSuccess('')
    try {
      const { data } = await api.patch(`/restaurants/${code}`, {
        name: editName.trim(),
        description: editDescription.trim(),
        address: editAddress.trim() || null,
        contact_phone: editContactPhone.trim() || null,
        contact_email: editContactEmail.trim() || null,
        status: editStatus,
      })
      setRestaurants((items) => items.map((item) => (
        (item.code || item.restaurant_code) === code ? { ...item, ...data } : item
      )))
      setSuccess(`Restaurant ${code} updated successfully.`)
      setEditTarget(null)
    } catch (requestError) {
      const message = requestError.response?.data?.error || 'Unable to update restaurant.'
      const fieldErrors = fieldErrorsFromResponse(message)
      if (fieldErrors) setEditFieldErrors(fieldErrors)
      else setEditError(message)
    } finally {
      setSaving(false)
    }
  }

  const updateSubscription = async (restaurant, next) => {
    const code = restaurant.code || restaurant.restaurant_code
    const previous = restaurant.subscription_status || 'active'
    setSubscriptionSaving(true)
    setError('')
    setRestaurants((items) => items.map((item) => (item.code === code || item.restaurant_code === code) ? { ...item, subscription_status: next } : item))
    try {
      await api.patch(`/restaurants/${code}/subscription`, { subscription_status: next })
      setSuccess(`Subscription ${next === 'active' ? 'activated' : 'deactivated'} for ${code}.`)
      return true
    }
    catch (requestError) {
      setRestaurants((items) => items.map((item) => (item.code === code || item.restaurant_code === code) ? { ...item, subscription_status: previous } : item))
      setError(requestError.response?.data?.error || 'Unable to update subscription.')
      return false
    } finally {
      setSubscriptionSaving(false)
    }
  }

  const toggleSubscription = (restaurant) => {
    if ((restaurant.subscription_status || 'active') === 'active') {
      setDeactivateTarget(restaurant)
      return
    }
    updateSubscription(restaurant, 'active')
  }

  const deactivateSubscription = async () => {
    if (await updateSubscription(deactivateTarget, 'inactive')) setDeactivateTarget(null)
  }

  const deleteRestaurant = async () => {
    const code = deleteTarget.code || deleteTarget.restaurant_code
    setSaving(true)
    try { await api.delete(`/restaurants/${code}`); setRestaurants((items) => items.filter((item) => (item.code || item.restaurant_code) !== code)); setSuccess('Restaurant deleted successfully.'); setDeleteTarget(null) }
    catch (requestError) { setError(requestError.response?.data?.error || 'Unable to delete restaurant.') }
    finally { setSaving(false) }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="page-eyebrow">Management</p><h1 className="page-title">Restaurants</h1></div><Button onClick={() => { setCreateError(''); setAddOpen(true) }}><Plus className="h-4 w-4" />Add restaurant</Button></div>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <Toast message={success} onDismiss={setSuccess} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or code" className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20" /></div><select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-500"><option value="all">All subscriptions</option><option value="active">Active</option><option value="inactive">Inactive</option></select><select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-500"><option value="created_desc">Newest first</option><option value="created_asc">Oldest first</option><option value="name_asc">Name A-Z</option><option value="name_desc">Name Z-A</option><option value="code_asc">Code ascending</option><option value="code_desc">Code descending</option></select></div>
        {loading ? <div className="space-y-3 p-5">{[1,2,3,4].map((item) => <Skeleton key={item} className="h-14 w-full" />)}</div> : filtered.length ? (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Code</th><th className="px-5 py-3">Restaurant</th><th className="px-5 py-3">Subscription</th><th className="px-5 py-3">Last menu update</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((restaurant) => { const code = restaurant.code || restaurant.restaurant_code; const active = (restaurant.subscription_status || 'active') === 'active'; const updated = restaurant.uploaded_at || restaurant.lastMenuUpdate; const restaurantName = restaurant.name || restaurant.restaurant_name; return <tr key={code} className="hover:bg-slate-50/70"><td className="px-5 py-4 text-sm font-semibold text-slate-700">{code}</td><td className="px-5 py-4"><p className="text-sm font-semibold text-slate-900">{restaurantName}</p></td><td className="px-5 py-4"><button role="switch" aria-checked={active} onClick={() => toggleSubscription(restaurant)} className="flex items-center gap-2 text-sm" aria-label={`Toggle subscription for ${restaurantName}`}><span className={`relative h-6 w-11 rounded-full transition ${active ? 'bg-teal-600' : 'bg-slate-300'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${active ? 'left-6' : 'left-1'}`} /></span><Badge tone={active ? 'green' : 'red'}>{active ? 'Active' : 'Inactive'}</Badge></button></td><td className="px-5 py-4 text-sm text-slate-500">{updated ? new Date(updated).toLocaleString() : 'No menu'}</td><td className="px-5 py-4"><div className="flex justify-end gap-2"><Button variant="secondary" className="px-3" onClick={() => navigate(`/restaurants/${code}`)}><Eye className="h-4 w-4" />View</Button><button onClick={() => openEdit(restaurant)} className="rounded-lg border border-slate-200 p-2.5 text-slate-500 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700" aria-label={`Edit ${restaurantName}`}><Pencil className="h-4 w-4" /></button><button onClick={() => setDeleteTarget(restaurant)} className="rounded-lg border border-slate-200 p-2.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${restaurantName}`}><Trash2 className="h-4 w-4" /></button></div></td></tr> })}</tbody></table></div>
        ) : <div className="p-12 text-center"><Building2 className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">No restaurants found</p><p className="mt-1 text-sm text-slate-500">Adjust the filters or add a new restaurant.</p></div>}
      </Card>
      <Modal
        open={addOpen}
        title="Add restaurant"
        description="Enter unique contact details. The restaurant code will be generated automatically."
        onClose={() => { setAddOpen(false); setCreateError('') }}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setAddOpen(false); setCreateError('') }}>Cancel</Button>
            <Button type="submit" form="restaurant-create-form" loading={saving}>Create restaurant</Button>
          </>
        }
      >
        <form id="restaurant-create-form" noValidate onSubmit={addRestaurant} className="space-y-4">
          {createError && <Alert>{createError}</Alert>}
          <Input label="Restaurant name (required)" value={name} onChange={(event) => updateFormField('name', event.target.value, setName, setCreateFieldErrors)} onBlur={() => validateFormField('name', name, setCreateFieldErrors)} error={createFieldErrors.name} placeholder="Example: The Garden Kitchen" maxLength={120} required />
          <Input
            label="Contact phone (11 digits, required)"
            type="tel"
            value={contactPhone}
            onChange={(event) => updateFormField('contact_phone', event.target.value.replace(/\D/g, '').slice(0, 11), setContactPhone, setCreateFieldErrors)}
            onBlur={() => validateFormField('contact_phone', contactPhone, setCreateFieldErrors)}
            error={createFieldErrors.contact_phone}
            placeholder="03001234567"
            inputMode="numeric"
            pattern="[0-9]{11}"
            title="Enter exactly 11 digits, with no spaces or symbols."
            maxLength={11}
            autoComplete="tel"
            required
          />
          <Input label="Contact email (required)" type="email" value={contactEmail} onChange={(event) => updateFormField('contact_email', event.target.value, setContactEmail, setCreateFieldErrors)} onBlur={() => validateFormField('contact_email', contactEmail, setCreateFieldErrors)} error={createFieldErrors.contact_email} placeholder="restaurant@example.com" maxLength={255} autoComplete="email" required />
          <Input label="Address (required)" value={address} onChange={(event) => updateFormField('address', event.target.value, setAddress, setCreateFieldErrors)} onBlur={() => validateFormField('address', address, setCreateFieldErrors)} error={createFieldErrors.address} placeholder="Street, city" maxLength={2000} autoComplete="street-address" required />
          <label className="block">
            <span className="ui-label mb-1.5 block text-sm font-medium">Description (optional)</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} className="ui-input w-full px-3 py-2 text-sm" />
          </label>
        </form>
      </Modal>
      <Modal
        open={!!editTarget}
        title="Edit restaurant"
        description="Restaurant name and contact details must remain valid and unique."
        onClose={() => { setEditTarget(null); setEditError('') }}
        footer={
          <>
            <Button variant="secondary" onClick={() => { setEditTarget(null); setEditError('') }}>Cancel</Button>
            <Button type="submit" form="restaurant-edit-form" loading={saving}>Save changes</Button>
          </>
        }
      >
        <form id="restaurant-edit-form" noValidate onSubmit={editRestaurant} className="space-y-4">
          {editError && <Alert>{editError}</Alert>}
          <Input label="Restaurant name (required)" value={editName} onChange={(event) => updateFormField('name', event.target.value, setEditName, setEditFieldErrors)} onBlur={() => validateFormField('name', editName, setEditFieldErrors)} error={editFieldErrors.name} maxLength={120} required />
          <Input
            label="Contact phone (11 digits, required)"
            type="tel"
            value={editContactPhone}
            onChange={(event) => updateFormField('contact_phone', event.target.value.replace(/\D/g, '').slice(0, 11), setEditContactPhone, setEditFieldErrors)}
            onBlur={() => validateFormField('contact_phone', editContactPhone, setEditFieldErrors)}
            error={editFieldErrors.contact_phone}
            placeholder="03001234567"
            inputMode="numeric"
            pattern="[0-9]{11}"
            title="Enter exactly 11 digits, with no spaces or symbols."
            maxLength={11}
            autoComplete="tel"
            required
          />
          <Input label="Contact email (required)" type="email" value={editContactEmail} onChange={(event) => updateFormField('contact_email', event.target.value, setEditContactEmail, setEditFieldErrors)} onBlur={() => validateFormField('contact_email', editContactEmail, setEditFieldErrors)} error={editFieldErrors.contact_email} maxLength={255} autoComplete="email" required />
          <Input label="Address (required)" value={editAddress} onChange={(event) => updateFormField('address', event.target.value, setEditAddress, setEditFieldErrors)} onBlur={() => validateFormField('address', editAddress, setEditFieldErrors)} error={editFieldErrors.address} maxLength={2000} autoComplete="street-address" required />
          <label className="block">
            <span className="ui-label mb-1.5 block text-sm font-medium">Restaurant status</span>
            <select value={editStatus} onChange={(event) => setEditStatus(event.target.value)} className="ui-input w-full text-sm">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="block">
            <span className="ui-label mb-1.5 block text-sm font-medium">Description (optional)</span>
            <textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={2000} rows={4} className="ui-input w-full px-3 py-2 text-sm" />
          </label>
        </form>
      </Modal>
      <Modal open={!!deactivateTarget} title="Deactivate subscription?" description="The public display will stop showing this restaurant's menu until the subscription is reactivated." onClose={() => setDeactivateTarget(null)} footer={<><Button variant="secondary" onClick={() => setDeactivateTarget(null)}>Keep active</Button><Button variant="danger" loading={subscriptionSaving} onClick={deactivateSubscription}>Deactivate subscription</Button></>}><p className="text-sm text-slate-600">Deactivate <strong>{deactivateTarget?.name || deactivateTarget?.restaurant_name}</strong> ({deactivateTarget?.code || deactivateTarget?.restaurant_code})?</p></Modal>
      <Modal open={!!deleteTarget} title="Delete restaurant" description="This action cannot be undone and will remove the restaurant menu history." onClose={() => setDeleteTarget(null)} footer={<><Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="danger" loading={saving} onClick={deleteRestaurant}>Delete restaurant</Button></>}><p className="text-sm text-slate-600">Delete <strong>{deleteTarget?.name || deleteTarget?.restaurant_name}</strong>?</p></Modal>
    </div>
  )
}
