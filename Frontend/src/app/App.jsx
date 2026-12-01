import { BrowserRouter } from 'react-router-dom'

import { AuthProvider } from '../auth/AuthContext'
import { LanguageProvider } from '../shared/i18n/LanguageProvider'
import { ToastProvider } from '../shared/toast/ToastProvider'
import Routes from './Routes'

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <Routes />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}
