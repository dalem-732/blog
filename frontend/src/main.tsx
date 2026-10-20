// src/main.tsx
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@/shared/api/serverErrorInterceptor"
import App from "@/app/App"
import { Provider } from "react-redux"
import { store } from "./app/store/config"
import { clearLegacyLocalStorageToken } from "@/features/auth/model/legacyTokenCleanup"

clearLegacyLocalStorageToken()

createRoot(document.getElementById("root")!).render(
	<Provider store={store}>
		<StrictMode>
			<App />
		</StrictMode>
	</Provider>,
)
