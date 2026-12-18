import { useEffect, useState } from 'react'
import { KeyRound, Mail, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/themeState'
import { Alert, Badge, Button, Card, Input } from '../components/ui'

export default function Profile() {
  const { admin, refreshAdmin, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [displayName, setDisplayName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    setDisplayName(admin?.displayName || '')
    setPhone(admin?.phone || '')
    setEmail(admin?.email || '')
  }, [admin])

  const saveProfile = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await api.patch('/auth/profile', { displayName: displayName.trim(), phone: phone.trim() || null })
      await refreshAdmin()
      setSuccess('Profile details updated.')
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to update profile.')
    } finally {
      setSaving(false)
    }
  }

  const saveEmail = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const { data } = await api.patch('/auth/email', { email: email.trim() })
      await logout()
      setSuccess(data.message)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to update email.')
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const { data } = await api.patch('/auth/password', { currentPassword, newPassword })
      await logout()
      setSuccess(data.message)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to change password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6"><p className="page-eyebrow">Account</p><h1 className="page-title">Profile settings</h1></div>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {success && <div className="mb-5"><Alert tone="success">{success}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Card className="p-5 lg:self-start">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-teal-600 text-xl font-semibold text-white">{(admin?.displayName || 'A').charAt(0).toUpperCase()}</div>
          <p className="mt-4 font-semibold text-slate-900">{admin?.displayName || 'Administrator'}</p>
          <p className="mt-1 break-all text-sm text-slate-500">{admin?.email}</p>
          <Badge tone="green" className="mt-3"><ShieldCheck className="mr-1 h-3.5 w-3.5" />{admin?.role || 'Administrator'}</Badge>
          {admin?.lastLoginAt && <p className="mt-4 text-xs text-slate-500">Last sign-in: {new Date(admin.lastLoginAt).toLocaleString()}</p>}
        </Card>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-sky-50 text-sky-700"><UserRound className="h-4 w-4" /></div><div><h2 className="text-base font-semibold text-slate-900">Personal details</h2><p className="text-sm text-slate-500">Update your administrator profile.</p></div></div>
            <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2"><Input label="Display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} required /><Input label="Phone" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} placeholder="+92 300 0000000" /><div className="sm:col-span-2 flex justify-end"><Button loading={saving}>Save profile</Button></div></form>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-50 text-amber-700"><Mail className="h-4 w-4" /></div><div><h2 className="text-base font-semibold text-slate-900">Email address</h2><p className="text-sm text-slate-500">Changing email signs you out.</p></div></div>
            <form onSubmit={saveEmail} className="flex flex-col gap-3 sm:flex-row"><div className="flex-1"><Input label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div><div className="sm:pt-[26px]"><Button loading={saving} variant="secondary">Update email</Button></div></form>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-violet-50 text-violet-700"><KeyRound className="h-4 w-4" /></div><div><h2 className="text-base font-semibold text-slate-900">Password</h2><p className="text-sm text-slate-500">Use at least 12 characters.</p></div></div>
            <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-2"><Input label="Current password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /><div /><Input label="New password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} maxLength={72} required /><Input label="Confirm password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} maxLength={72} required /><div className="sm:col-span-2 flex justify-end"><Button loading={saving} variant="secondary">Change password</Button></div></form>
          </Card>

          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-violet-50 text-violet-700">{theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}</div><div><h2 className="text-base font-semibold text-slate-900">Appearance</h2><p className="text-sm text-slate-500">Your {theme} theme is saved on this device.</p></div></div>
            <Button variant="secondary" onClick={toggleTheme}>{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</Button>
          </Card>
        </div>
      </div>
    </div>
  )
}
