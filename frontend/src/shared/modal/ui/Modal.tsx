import type { ReactNode } from "react"
import { createPortal } from "react-dom"

interface IModal {
	open: boolean;
	children: ReactNode;
}

export const Modal = ({ open, children }:IModal) => {
	return createPortal(
		<dialog open={open}>{ children }</dialog>,
		document.getElementById("modal")!
	)
}

