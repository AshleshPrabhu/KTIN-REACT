import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Route, Routes, BrowserRouter as Router } from 'react-router-dom'
import { SocketProvider } from '../context/SocketProvider.tsx'
import Login from './pages/Login.tsx'
import SignUp from './pages/SignUp.tsx'
import Room from './pages/Room.tsx'
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SocketProvider>
        <Router>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/home" element={<Room />} />
          </Routes>
        </Router>
    </SocketProvider>
    </StrictMode>,
)
