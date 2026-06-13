import { create } from 'zustand'
import api from '../utils/api'

const useAuthStore = create((set) => ({
  user: JSON.parse(localStorage.getItem('pharma_user') || 'null'),
  token: localStorage.getItem('pharma_token') || null,
  isAuthenticated: !!localStorage.getItem('pharma_token'),

  login: async (email, password) => {
    const res = await api.post('/auth/login', { email, password })
    const { token, user } = res.data
    localStorage.setItem('pharma_token', token)
    localStorage.setItem('pharma_user', JSON.stringify(user))
    set({ token, user, isAuthenticated: true })
    return user
  },

  logout: () => {
    localStorage.removeItem('pharma_token')
    localStorage.removeItem('pharma_user')
    set({ token: null, user: null, isAuthenticated: false })
  },
}))

export default useAuthStore
