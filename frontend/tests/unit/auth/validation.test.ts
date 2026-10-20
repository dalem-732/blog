import { describe, expect, it } from "vitest"
import {
	trimEmail,
	validateEmailTz,
	PASSWORD_FIELD_HELPER_TEXT,
	VALIDATE_AGREEMENT,
	VALIDATE_AGREEMENT_REQUIRED,
	VALIDATE_CONFIRM_PASSWORD,
	VALIDATE_EMAIL,
	VALIDATE_LOGIN_PASSWORD,
	VALIDATE_LOGIN_EMAIL,
	VALIDATE_PASSWORD,
	VALIDATE_USERNAME,
} from "@/features/auth/model/validation"
import { runRegisterOptionsValidationTyped } from "./runRegisterOptionsValidation"

const validPassword = "Test1234!$%Abc"
const specialCharHint = "Password must contain at least one special character (!@$%^*(),.?:{}|)"

const run = runRegisterOptionsValidationTyped

function mkDomain(total: number): string {
	const labels: string[] = []
	let rem = total
	while (rem > 0) {
		const lab = Math.min(63, rem)
		labels.push("a".repeat(lab))
		rem -= lab
		if (rem > 0) rem -= 1
	}
	return labels.join(".")
}

describe("trimEmail", () => {
	it("обрезает пробелы по краям", () => {
		expect(trimEmail("  user@example.com  ")).toBe("user@example.com")
	})
})

describe("validateEmailTz", () => {
	it("принимает домен длиной 159 символов", () => {
		expect(validateEmailTz(`u@${mkDomain(159)}`)).toBe(true)
	})

	it("отклоняет домен длиной 160 символов", () => {
		expect(validateEmailTz(`u@${mkDomain(160)}`)).toBe("Email domain must not exceed 159 characters")
	})

	it("отклоняет local-part длиной 65 символов", () => {
		expect(validateEmailTz(`${"a".repeat(65)}@example.com`)).toBe(
			"Email local part must not exceed 64 characters",
		)
	})

	it("отклоняет plus-адресацию (символ + не в ТЗ)", () => {
		expect(validateEmailTz("user+tag@example.com")).toBe("Invalid email format")
	})
})

describe("VALIDATE_EMAIL", () => {
	it("принимает валидный email", () => {
		expect(run(VALIDATE_EMAIL, "user@example.com")).toBe(true)
	})

	it("принимает email с пробелами по краям", () => {
		expect(run(VALIDATE_EMAIL, "  user@example.com  ")).toBe(true)
	})

	it("отклоняет пустую строку", () => {
		expect(run(VALIDATE_EMAIL, "")).toBe("Field cannot be empty.")
	})

	it("отклоняет строку из одних пробелов", () => {
		expect(run(VALIDATE_EMAIL, "   ")).toBe("Field cannot be empty.")
	})

	it("отклоняет невалидный формат", () => {
		expect(run(VALIDATE_EMAIL, "not-an-email")).toBe("Invalid email format")
	})

	it("отклоняет email длиннее 254 символов", () => {
		const local = "a".repeat(250)
		expect(run(VALIDATE_EMAIL, `${local}@b.co`)).toBe("Email must not exceed 254 characters")
	})
})

describe("VALIDATE_PASSWORD", () => {
	const allowedSpecialChars = ["!", "@", "$", "%", "^", "*", "(", ")", ",", ".", "?", ":", "{", "}", "|"]
	const oldNowForbiddenSpecialChars = ["&", "<", ">", '"']

	it("принимает пароль, соответствующий правилам", () => {
		expect(run(VALIDATE_PASSWORD, validPassword, { email: "other@example.com" })).toBe(true)
	})

	it("отклоняет пустой пароль", () => {
		expect(run(VALIDATE_PASSWORD, "")).toBe("Field cannot be empty.")
	})

	it("отклоняет пароль короче 12 символов", () => {
		expect(run(VALIDATE_PASSWORD, "Aa1!bbbbb")).toBe("Password must contain at least 12 characters")
	})

	it("отклоняет пароль длиннее 100 символов", () => {
		expect(run(VALIDATE_PASSWORD, `${validPassword}${"a".repeat(90)}`)).toBe(
			"Password must contain no more than 100 characters",
		)
	})

	it("отклоняет пароль без заглавной буквы", () => {
		expect(run(VALIDATE_PASSWORD, "test1234!$%abc")).toBe(
			"Password must contain at least one uppercase letter",
		)
	})

	it("отклоняет пароль без строчной буквы", () => {
		expect(run(VALIDATE_PASSWORD, "TEST1234!$%ABC")).toBe(
			"Password must contain at least one lowercase letter",
		)
	})

	it("отклоняет пароль без цифры", () => {
		expect(run(VALIDATE_PASSWORD, "TestTest!$%Abc")).toBe("Password must contain at least one digit")
	})

	it("отклоняет пароль без спецсимвола", () => {
		expect(run(VALIDATE_PASSWORD, "Test1234Abcde")).toBe(
			specialCharHint,
		)
	})

	it.each(["#", "'", '"', "\\", ";", "/", "<", ">", "&"])(
		"отклоняет запрещённый символ %s",
		(char) => {
			const password = `Test1234!$%${char}Abc`
			expect(run(VALIDATE_PASSWORD, password)).toBe("Password contains invalid characters")
		},
	)

	it("не засчитывает # как допустимый спецсимвол", () => {
		expect(run(VALIDATE_PASSWORD, "Test1234#Abcde")).toBe(
			specialCharHint,
		)
	})

	it("отклоняет # при наличии другого спецсимвола", () => {
		expect(run(VALIDATE_PASSWORD, "Test1234!$%#Abc")).toBe("Password contains invalid characters")
	})

	it.each(allowedSpecialChars)(
		"принимает каждый разрешенный спецсимвол %s как валидный",
		(char) => {
			const password = `Test1234${char}Abc`
			expect(run(VALIDATE_PASSWORD, password)).toBe(true)
		},
	)

	it.each(oldNowForbiddenSpecialChars)(
		"не засчитывает бывший спецсимвол %s как valid special, если он единственный",
		(char) => {
			const password = `Test1234${char}Abc`
			expect(run(VALIDATE_PASSWORD, password)).toBe(specialCharHint)
		},
	)

	it("сохраняет приоритет ошибки special character для пароля только с &", () => {
		expect(run(VALIDATE_PASSWORD, "Test1234&Abc")).toBe(specialCharHint)
	})

	it("сохраняет приоритет ошибки special character для пароля только с #", () => {
		expect(run(VALIDATE_PASSWORD, "Test1234#Abc")).toBe(specialCharHint)
	})

	it("отклоняет пароль с local-part email", () => {
		expect(
			run(VALIDATE_PASSWORD, "MySecretuser1!$", { email: "user@example.com" }),
		).toBe("Password cannot contain your email")
	})

	it("не отклоняет пароль только с доменной частью email", () => {
		expect(
			run(VALIDATE_PASSWORD, validPassword, { email: "user@example.com" }),
		).toBe(true)
	})

	it("учитывает пробелы в email при проверке local-part", () => {
		expect(
			run(VALIDATE_PASSWORD, "MySecretuser1!$", { email: "  user@example.com  " }),
		).toBe("Password cannot contain your email")
	})
})

describe("VALIDATE_CONFIRM_PASSWORD", () => {
	it("принимает совпадающие пароли", () => {
		expect(
			run(VALIDATE_CONFIRM_PASSWORD, validPassword, { password: validPassword }),
		).toBe(true)
	})

	it("отклоняет несовпадающие пароли", () => {
		expect(
			run(VALIDATE_CONFIRM_PASSWORD, "Other1234!$%Xy", { password: validPassword }),
		).toBe("Passwords do not match")
	})

	it("отклоняет подтверждение длиннее 100 символов", () => {
		const longPassword = `${validPassword}${"a".repeat(90)}`
		expect(
			run(VALIDATE_CONFIRM_PASSWORD, longPassword, { password: longPassword }),
		).toBe("Password must contain no more than 100 characters")
	})
})

describe("VALIDATE_USERNAME", () => {
	it("принимает валидный nickname", () => {
		expect(run(VALIDATE_USERNAME, "valid_user")).toBe(true)
	})

	it("отклоняет короче 3 символов", () => {
		expect(run(VALIDATE_USERNAME, "ab")).toBe("Username must contain between 3 and 30 characters")
	})

	it("отклоняет длиннее 30 символов", () => {
		expect(run(VALIDATE_USERNAME, "a".repeat(31))).toBe(
			"Username must contain between 3 and 30 characters",
		)
	})

	it("отклоняет недопустимые символы", () => {
		expect(run(VALIDATE_USERNAME, "user-name")).toBe("Username contains invalid characters")
	})

	it("отклоняет nickname, начинающийся с точки или подчёркивания", () => {
		expect(run(VALIDATE_USERNAME, "_user")).toBe(
			"Username cannot start or end with a dot or underscore",
		)
	})

	it("отклоняет nickname, заканчивающийся точкой или подчёркиванием", () => {
		expect(run(VALIDATE_USERNAME, "user.")).toBe(
			"Username cannot start or end with a dot or underscore",
		)
	})

	it("отклоняет двойные точки", () => {
		expect(run(VALIDATE_USERNAME, "user..name")).toBe("Username cannot contain consecutive dots")
	})

	it("отклоняет двойные подчёркивания", () => {
		expect(run(VALIDATE_USERNAME, "user__name")).toBe(
			"Username cannot contain consecutive underscores",
		)
	})
})

describe("VALIDATE_LOGIN", () => {
	it("требует email/username", () => {
		expect(run(VALIDATE_LOGIN_EMAIL, "")).toBe("Field cannot be empty.")
	})

	it("отклоняет невалидный формат email", () => {
		expect(run(VALIDATE_LOGIN_EMAIL, "not-an-email")).toBe("Invalid email format")
	})

	it("отклоняет домен длиннее 159 символов", () => {
		expect(run(VALIDATE_LOGIN_EMAIL, `u@${mkDomain(160)}`)).toBe(
			"Email domain must not exceed 159 characters",
		)
	})

	it("требует пароль", () => {
		expect(run(VALIDATE_LOGIN_PASSWORD, "")).toBe("Field cannot be empty.")
	})

	it("отклоняет пароль длиннее 100 символов", () => {
		expect(run(VALIDATE_LOGIN_PASSWORD, `${validPassword}${"a".repeat(90)}`)).toBe(
			"Password must contain no more than 100 characters",
		)
	})

	it("отклоняет пароль короче 12 символов", () => {
		expect(run(VALIDATE_LOGIN_PASSWORD, "Aa1!bbbbb")).toBe(
			"Password must contain at least 12 characters",
		)
	})
})

describe("PASSWORD_FIELD_HELPER_TEXT", () => {
	it("содержит полный список спецсимволов для подсказки под полем пароля", () => {
		expect(PASSWORD_FIELD_HELPER_TEXT).toBe(
			"Include at least one special character: !@$%^*(),.?:{}|",
		)
	})
})

describe("VALIDATE_AGREEMENT", () => {
	it("содержит корректный required-текст для privacy policy", () => {
		expect(VALIDATE_AGREEMENT.required).toBe("You must accept the privacy policy")
	})

	it("валидатор задан как required-правило", () => {
		expect(typeof VALIDATE_AGREEMENT.required).toBe("string")
	})
})

describe("VALIDATE_AGREEMENT_REQUIRED", () => {
	it("содержит корректный required-текст для terms of service", () => {
		expect(VALIDATE_AGREEMENT_REQUIRED.required).toBe("You must accept terms of service")
	})

	it("валидатор задан как required-правило", () => {
		expect(typeof VALIDATE_AGREEMENT_REQUIRED.required).toBe("string")
	})
})