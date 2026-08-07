// ============================================
// SISTEMA DE AUTENTICACIÓN Y VALIDACIÓN
// ============================================

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer")
  if (!container) return

  const toast = document.createElement("div")
  toast.className = `toast ${type}`
  toast.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${
              type === "success"
                ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
                : '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>'
            }
        </svg>
        <span>${message}</span>
    `

  container.appendChild(toast)

  setTimeout(() => {
    toast.style.animation = "slideOutRight 0.3s ease"
    setTimeout(() => toast.remove(), 300)
  }, 3000)
}

function isPrivateIp(hostname) {
  if (!hostname) return false
  if (hostname === "::1") return true
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return false
  if (hostname.startsWith("10.") || hostname.startsWith("192.168.")) return true
  const [, secondOctet = "0"] = hostname.split(".")
  const second = Number.parseInt(secondOctet, 10)
  return hostname.startsWith("172.") && second >= 16 && second <= 31
}

const REMOTE_API_BASE_URL = "http://127.0.0.1:3000"

function getApiBaseUrl() {
  if (typeof window.__API_BASE_URL__ === "string" && window.__API_BASE_URL__.trim()) {
    return window.__API_BASE_URL__.trim().replace(/\/$/, "")
  }

  return REMOTE_API_BASE_URL
}

const API_BASE_URL = getApiBaseUrl()
const LOGIN_ENDPOINT = `${API_BASE_URL}/login`
const REGISTER_ENDPOINT = `${API_BASE_URL}/register`

function setupPasswordToggle(inputId, buttonId) {
  const input = document.getElementById(inputId)
  const button = document.getElementById(buttonId)

  if (button && input) {
    button.addEventListener("click", () => {
      const type = input.type === "password" ? "text" : "password"
      input.type = type

      button.innerHTML =
        type === "password"
          ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                   </svg>`
          : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                    <line x1="1" y1="1" x2="23" y2="23"></line>
                   </svg>`
    })
  }
}

function checkPasswordStrength(password) {
  let strength = 0

  if (password.length >= 8) strength++
  if (password.match(/[a-z]/) && password.match(/[A-Z]/)) strength++
  if (password.match(/[0-9]/)) strength++
  if (password.match(/[^a-zA-Z0-9]/)) strength++

  return strength
}

function updatePasswordStrengthIndicator(password, container) {
  if (!container) return

  const fill = container.querySelector(".strength-fill")
  const text = container.querySelector(".strength-text")
  if (!fill || !text) return

  if (!password) {
    fill.style.width = "0%"
    fill.style.backgroundColor = "#d1d5db"
    text.textContent = ""
    return
  }

  const strength = checkPasswordStrength(password)
  const widthMap = [0, 25, 50, 75, 100]
  const labelMap = ["Muy débil", "Débil", "Aceptable", "Fuerte", "Muy fuerte"]
  const colorMap = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#15803d"]

  fill.style.width = `${widthMap[strength]}%`
  fill.style.backgroundColor = colorMap[strength]
  text.textContent = labelMap[strength]
}

function validateEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return re.test(email)
}

function validateField(input, errorElement, validationFn, errorMessage) {
  if (!input || !errorElement) return false

  const value = input.value.trim()

  if (!value) {
    errorElement.textContent = "Este campo es requerido"
    errorElement.classList.add("show")
    input.classList.add("error")
    return false
  }

  if (validationFn && !validationFn(value)) {
    errorElement.textContent = errorMessage
    errorElement.classList.add("show")
    input.classList.add("error")
    return false
  }

  errorElement.textContent = ""
  errorElement.classList.remove("show")
  input.classList.remove("error")
  return true
}

function storeAuthData(token, user) {
  if (token) {
    localStorage.setItem("authToken", token)
  }
  if (user) {
    localStorage.setItem("user", JSON.stringify(user))
  }
}

function redirectByRole(role) {
  const normalizedRole = String(role || "").toLowerCase()
  if (normalizedRole === "admin") {
    window.location.href = "dashboard.html"
    return
  }
  if (normalizedRole === "supervisor") {
    window.location.href = "dashboard_supervisor.html"
    return
  }
  window.location.href = "index.html"
}

const loginForm = document.getElementById("loginForm")
if (loginForm) {
  setupPasswordToggle("password", "togglePassword")

  const emailInput = document.getElementById("email")
  const passwordInput = document.getElementById("password")
  const rememberCheckbox = document.getElementById("remember")
  const emailError = document.getElementById("emailError")
  const passwordError = document.getElementById("passwordError")

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault()

    const isEmailValid = validateField(emailInput, emailError, validateEmail, "Correo inválido")
    const isPasswordValid = validateField(
      passwordInput,
      passwordError,
      (value) => value.length >= 6,
      "Ingresa tu contraseña",
    )

    if (!isEmailValid || !isPasswordValid) {
      return
    }

    loginForm.classList.add("submitting")
    const emailValue = emailInput.value.trim().toLowerCase()
    const passwordValue = passwordInput.value

    try {
      const response = await fetch(LOGIN_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: emailValue,
          password: passwordValue,
        }),
      })

      let data = {}
      try {
        data = await response.json()
      } catch (err) {
        data = {}
      }

      if (!response.ok) {
        const message = data?.message || data?.error || "Credenciales inválidas. Intenta de nuevo."
        throw new Error(message)
      }

      const token = data?.token || data?.authToken || data?.accessToken
      const user = data?.user || data?.data?.user

      storeAuthData(token, user)

      if (rememberCheckbox && rememberCheckbox.checked) {
        localStorage.setItem("rememberedEmail", emailValue)
      } else {
        localStorage.removeItem("rememberedEmail")
      }

      showToast("Inicio de sesión exitoso", "success")

      setTimeout(() => {
        redirectByRole(user?.role)
      }, 800)
    } catch (error) {
      console.error("Error en el login:", error)
      showToast(error.message || "No se pudo iniciar sesión. Intenta más tarde.", "error")
    } finally {
      loginForm.classList.remove("submitting")
    }
  })

  const rememberedEmail = localStorage.getItem("rememberedEmail")
  if (rememberedEmail && emailInput) {
    emailInput.value = rememberedEmail
    if (rememberCheckbox) {
      rememberCheckbox.checked = true
    }
  }
}

const registerForm = document.getElementById("registerForm")
if (registerForm) {
  setupPasswordToggle("password", "togglePassword")
  setupPasswordToggle("confirmPassword", "toggleConfirmPassword")

  const nameInput = document.getElementById("name")
  const emailInput = document.getElementById("email")
  const passwordInput = document.getElementById("password")
  const confirmPasswordInput = document.getElementById("confirmPassword")
  const termsCheckbox = document.getElementById("terms")

  const nameError = document.getElementById("nameError")
  const emailError = document.getElementById("emailError")
  const passwordError = document.getElementById("passwordError")
  const confirmPasswordError = document.getElementById("confirmPasswordError")

  const passwordStrengthContainer = document.getElementById("passwordStrength")
  if (passwordInput) {
    updatePasswordStrengthIndicator(passwordInput.value, passwordStrengthContainer)
    passwordInput.addEventListener("input", (event) => {
      updatePasswordStrengthIndicator(event.target.value, passwordStrengthContainer)
    })
  }

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault()

    const isNameValid = validateField(
      nameInput,
      nameError,
      (value) => value.length >= 3,
      "Ingresa tu nombre completo",
    )
    const isEmailValid = validateField(emailInput, emailError, validateEmail, "Correo inválido")
    const isPasswordValid = validateField(
      passwordInput,
      passwordError,
      (value) => value.length >= 8,
      "La contraseña debe tener al menos 8 caracteres",
    )

    let isConfirmValid = false
    if (!confirmPasswordInput || !confirmPasswordError) {
      isConfirmValid = false
    } else if (!confirmPasswordInput.value.trim()) {
      confirmPasswordError.textContent = "Confirma tu contraseña"
      confirmPasswordError.classList.add("show")
      confirmPasswordInput.classList.add("error")
    } else if (passwordInput && confirmPasswordInput.value !== passwordInput.value) {
      confirmPasswordError.textContent = "Las contraseñas no coinciden"
      confirmPasswordError.classList.add("show")
      confirmPasswordInput.classList.add("error")
    } else {
      confirmPasswordError.textContent = ""
      confirmPasswordError.classList.remove("show")
      confirmPasswordInput.classList.remove("error")
      isConfirmValid = true
    }

    if (!termsCheckbox?.checked) {
      showToast("Debes aceptar los términos y condiciones", "error")
      return
    }

    if (!isNameValid || !isEmailValid || !isPasswordValid || !isConfirmValid) {
      return
    }

    registerForm.classList.add("submitting")
    const emailValue = emailInput?.value.trim().toLowerCase()

    try {
      const response = await fetch(REGISTER_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: nameInput?.value.trim(),
          email: emailValue,
          password: passwordInput?.value,
          confirmPassword: confirmPasswordInput?.value,
          termsAccepted: Boolean(termsCheckbox?.checked),
        }),
      })

      let data = {}
      try {
        data = await response.json()
      } catch (err) {
        data = {}
      }

      if (!response.ok) {
        const message = data?.message || "No se pudo completar el registro."
        throw new Error(message)
      }

      const token = data?.token || data?.authToken || data?.accessToken
      const user = data?.user || data?.data?.user
      storeAuthData(token, user)

      showToast("Registro exitoso", "success")

      setTimeout(() => {
        redirectByRole(user?.role)
      }, 1200)
    } catch (error) {
      console.error("Error en el registro:", error)
      showToast(error.message || "Error inesperado al registrar. Intenta más tarde.", "error")
    } finally {
      registerForm.classList.remove("submitting")
    }
  })

  if (emailInput && emailError) {
    emailInput.addEventListener("blur", () => {
      if (emailInput.value.trim()) {
        validateField(emailInput, emailError, validateEmail, "Correo inválido")
      }
    })
  }

  if (confirmPasswordInput && confirmPasswordError && passwordInput) {
    confirmPasswordInput.addEventListener("blur", () => {
      if (!confirmPasswordInput.value.trim()) {
        return
      }

      if (confirmPasswordInput.value !== passwordInput.value) {
        confirmPasswordError.textContent = "Las contraseñas no coinciden"
        confirmPasswordError.classList.add("show")
        confirmPasswordInput.classList.add("error")
      } else {
        confirmPasswordError.textContent = ""
        confirmPasswordError.classList.remove("show")
        confirmPasswordInput.classList.remove("error")
      }
    })
  }
}
