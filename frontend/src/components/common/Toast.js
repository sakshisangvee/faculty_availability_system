import React, { createContext, useContext, useState, useCallback } from "react";

const ToastContext = createContext();

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = "info", duration = 3000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div style={styles.toastContainer}>
        {toasts.map((toast) => (
          <div
            key={toast.id}
            style={{
              ...styles.toast,
              ...styles[toast.type],
            }}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const styles = {
  toastContainer: {
    position: "fixed",
    top: 24,
    right: 24,
    zIndex: 9999,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  toast: {
    minWidth: 220,
    padding: "14px 22px",
    borderRadius: 12,
    color: "#fff",
    fontWeight: "bold",
    boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
    marginBottom: 4,
    background: "#7e57c2",
    opacity: 0.97,
    fontSize: 16,
    transition: "all 0.3s",
  },
  info: {
    background: "#7e57c2",
  },
  success: {
    background: "#43a047",
  },
  error: {
    background: "#e53935",
  },
};
