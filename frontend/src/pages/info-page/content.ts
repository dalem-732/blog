import { resolveLocale, type AppLocale } from "@/shared/locale"

interface IInfoPageContent {
	title: string
	content: string[]
}

const cookiePolicy: Record<AppLocale, IInfoPageContent> = {
	en: {
		title: "Cookie Policy",
		content: [
			"PostLink uses cookies to keep the site working correctly, to analyze traffic, and to "
			+ "improve your experience. By continuing to browse our site, you consent to our use of "
			+ "cookies as described in this Policy.",
			"The cookies we set are strictly necessary for the Service: after a successful login we "
			+ "issue the access_token and refresh_token cookies, which keep you signed in across page "
			+ "reloads and across the REST and WebSocket parts of the platform. They are HttpOnly, "
			+ "limited to same-site requests, and transmitted over HTTPS in production, so scripts "
			+ "running in your browser cannot read them. Without these cookies authentication, live "
			+ "chat, and notifications cannot work.",
			"We analyze traffic from server-side request logs: such as IP address, browser type, "
			+ "requested pages, and failed requests, and not through advertising or third-party "
			+ "tracking cookies. We do not set advertising cookies, we do not use cookies to build "
			+ "marketing profiles, and we do not share cookie data with ad networks.",
			"The cookie notice shown on your first visit records your acknowledgement in your browser's "
			+ "local storage, so it is not displayed again on later visits. You can delete or block "
			+ "cookies at any time in your browser settings; keep in mind that blocking the cookies "
			+ "listed above signs you out and prevents you from logging in again. Questions about this "
			+ "Policy should be directed to privacy@postlink.com.",
		],
	},
	ru: {
		title: "Политика использования Cookie",
		content: [
			"PostLink использует файлы Cookie, чтобы обеспечить корректную работу сайта, анализировать "
			+ "трафик и улучшать ваш пользовательский опыт. Продолжая просматривать наш сайт, вы "
			+ "соглашаетесь с использованием файлов Cookie на условиях настоящей Политики.",
			"Файлы Cookie, которые мы устанавливаем, строго необходимы для работы Сервиса: после "
			+ "успешного входа мы выдаём cookie access_token и refresh_token - они сохраняют вашу "
			+ "сессию при перезагрузке страницы, а также в REST- и WebSocket-части платформы. Эти "
			+ "cookie помечены флагом HttpOnly, ограничены запросами с того же сайта и передаются по "
			+ "HTTPS в production, поэтому скрипты в вашем браузере не могут их прочитать. Без них не "
			+ "работают авторизация, живой чат и уведомления.",
			"Трафик мы анализируем по серверным логам запросов: IP-адрес, тип браузера, запрошенные "
			+ "страницы и неуспешные запросы, а не через рекламные или сторонние отслеживающие "
			+ "Cookie. Мы не устанавливаем рекламные Cookie, не используем их для построения "
			+ "маркетинговых профилей и не передаём данные Cookie рекламным сетям.",
			"Уведомление о файлах Cookie, которое показывается при первом посещении, сохраняет ваше "
			+ "согласие в локальном хранилище браузера, поэтому при следующих визитах оно не "
			+ "появляется. Вы можете в любой момент удалить или заблокировать Cookie в настройках "
			+ "браузера; учтите, что блокировка перечисленных выше файлов завершит вашу сессию и не "
			+ "позволит войти снова. Вопросы по настоящей Политике направляйте на privacy@postlink.com.",
		],
	},
}

export const pageContent = {
	about: {
		title: "About Us",
		content: [
			"PostLink is a modern blogging platform that combines the best of social interaction and content creation. "
			+ "We believe in connecting people through meaningful conversations.",
			"Our mission is to provide a space where writers can share their thoughts, ideas, and stories, "
			+ "and readers can engage in real-time discussions through our live chat feature.",
			"Founded in 2025, PostLink is built by a team of passionate developers and designers "
			+ "who value simplicity, performance, and community.",
		],
	},
	careers: {
		title: "Careers / Jobs",
		content: [
			"Join our team and help us shape the future of online publishing. "
			+ "We are always looking for talented individuals who share our passion for technology and community.",
			"Current openings: Full-stack Developer, Frontend Engineer, UX/UI Designer, Product Manager, "
			+ "and Community Lead. We offer remote work options and a collaborative culture.",
			"If you are interested in working with us, please send your resume and portfolio to careers@postlink.com. "
			+ "We look forward to hearing from you!",
		],
	},
	press: {
		title: "Press",
		content: [
			"For media inquiries, press releases, and interview requests, "
			+ "please contact our press team at press@postlink.com.",
			"We are proud of our journey and always happy to share our story. "
			+ "You can find our latest press kit and high-resolution logos in the download section below.",
			"Stay tuned for upcoming announcements about new features, partnerships, and community events.",
		],
	},
	blog: {
		title: "Blog",
		content: [
			"Welcome to the PostLink blog — your source for updates, tips, and stories from our team and community.",
			"Here we share insights about product development, design decisions, and the future of our platform. "
			+ "We also feature guest posts from our users and industry experts.",
			"Subscribe to our newsletter to receive the latest blog posts directly in your inbox. Happy reading!",
		],
	},
	terms: {
		title: "Terms of Service",
		content: [
			"By using PostLink, you agree to comply with our Terms of Service. "
			+ "Please read them carefully before using the platform.",
			"You are responsible for the content you post. "
			+ "We reserve the right to remove any content that violates our community guidelines or applicable laws.",
			"We do not claim ownership of your content, but by posting it you grant us a license "
			+ "to display it on our platform. "
			+ "You retain all rights to your work.",
		],
	},
	privacy: {
		title: "Политика конфиденциальности / Privacy Policy",
		content: [
			"Настоящая Политика конфиденциальности объясняет, каким образом PostLink, Inc. "
			+ "(«PostLink», «мы», «нас» или «наш») собирает, использует, раскрывает и защищает "
			+ "вашу информацию при использовании нашей платформы для блогов, включая веб-сайт, "
			+ "мобильные приложения и связанные с ними сервисы (далее — «Сервис»). "
			+ "Настоящая политика вступает в силу с момента, когда вы впервые получаете доступ "
			+ "к Сервису, и распространяется на всех пользователей — как зарегистрированных, "
			+ "так и незарегистрированных.",
			"Мы собираем информацию, которую вы предоставляете нам напрямую: "
			+ "имя, адрес электронной почты, имя пользователя, пароль, "
			+ "фотографию профиля, а также любой контент, который вы публикуете, "
			+ "комментируете или которым делитесь на платформе. "
			+ "Мы также автоматически собираем определённую техническую информацию "
			+ "при использовании Сервиса, включая ваш IP-адрес, тип браузера, "
			+ "идентификаторы устройства, операционную систему, реферальные URL-адреса "
			+ "и просмотренные страницы, с помощью файлов cookie, журналов "
			+ "и аналогичных технологий отслеживания.",
			"Мы используем собранную информацию для того, чтобы обеспечивать работу, "
			+ "поддерживать и улучшать Сервис; создавать и управлять вашей учётной записью; "
			+ "персонализировать вашу ленту и рекомендации; связываться с вами "
			+ "по вопросам обновлений, оповещений о безопасности и обращений в поддержку; "
			+ "выявлять, предотвращать и устранять мошенничество, злоупотребления "
			+ "и технические проблемы; а также выполнять наши юридические обязательства.",
			"Если это требуется применимым законодательством, мы обрабатываем ваши "
			+ "персональные данные на основании вашего согласия, необходимости обработки "
			+ "для исполнения договора с вами, наших законных интересов в эксплуатации "
			+ "и улучшении Сервиса либо исполнения юридической обязанности. "
			+ "Вы можете отозвать своё согласие в любой момент, связавшись с нами, "
			+ "без ущерба для правомерности обработки, осуществлённой до отзыва согласия.",
			"Мы не продаём ваши персональные данные. Мы можем передавать вашу информацию "
			+ "сторонним поставщикам услуг, выполняющим работы от нашего имени "
			+ "(например, хостинг, аналитика и поддержка пользователей), другим пользователям "
			+ "— в той мере, в какой вы решили сделать контент публичным, а также в случаях, "
			+ "предусмотренных законом, по юридическому запросу или для защиты прав, "
			+ "имущества и безопасности PostLink, наших пользователей либо общественности.",
			"Мы храним ваши персональные данные до тех пор, пока ваша учётная запись "
			+ "остаётся активной, либо в течение срока, необходимого для предоставления "
			+ "вам Сервиса. При удалении учётной записи мы удалим или обезличим "
			+ "ваши персональные данные в разумный срок, за исключением случаев, "
			+ "когда их хранение требуется для соблюдения юридических, налоговых "
			+ "или бухгалтерских обязательств либо для разрешения споров.",
			"В зависимости от вашей юрисдикции вы можете иметь право на доступ к своим персональным данным, их "
			+ "исправление, обновление или удаление, право возражать против определённой обработки или ограничивать "
			+ "её, право получить копию своих данных в машиночитаемом формате, а также право подать жалобу в орган "
			+ "по защите персональных данных. Чтобы реализовать любое из этих прав, свяжитесь с нами по адресу "
			+ "privacy@postlink.com.",
			"Мы применяем административные, технические и физические меры защиты, предназначенные для предотвращения "
			+ "несанкционированного доступа, изменения, раскрытия или уничтожения ваших персональных данных, включая "
			+ "шифрование при передаче и хранении, контроль доступа и регулярные проверки безопасности. Однако ни "
			+ "один способ передачи или хранения данных не является абсолютно надёжным, и мы не можем гарантировать "
			+ "полную безопасность.",
			"Сервис не предназначен для лиц младше 16 лет, и мы сознательно не собираем персональные данные детей "
			+ "младше 16 лет. Если нам станет известно, что мы собрали персональные данные ребёнка младше 16 лет без "
			+ "подтверждённого согласия родителей, мы предпримем меры по удалению такой информации.",
			"Мы можем время от времени обновлять настоящую Политику конфиденциальности, чтобы отразить изменения в "
			+ "нашей практике либо по юридическим, операционным или регуляторным причинам. О существенных изменениях "
			+ "мы уведомим вас, разместив обновлённую политику на этой странице и обновив дату вступления в силу. "
			+ "Продолжение использования Сервиса после таких изменений означает ваше согласие с обновлённой "
			+ "политикой.",
			"Если у вас возникли вопросы или замечания относительно настоящей Политики конфиденциальности или наших "
			+ "практик обработки данных, пожалуйста, свяжитесь с нами по адресу privacy@postlink.com или напишите "
			+ "нам по адресу: ул. Петербургская, д. 42, офис 12, Москва, 127018, Россия.",
			"Ниже приведён текст настоящей Политики конфиденциальности на английском языке. "
			+ "The English-language version of this Privacy Policy follows below.",
			"This Privacy Policy explains how PostLink, Inc." 
			+ "(\"PostLink\", \"we\", \"us\", or \"our\") collects, uses, "
			+ "discloses, and safeguards your information when you use our blogging platform, including our website, "
			+ "mobile applications, and related services (collectively, the \"Service\"). This policy is effective as "
			+ "of the date you first access the Service and applies to all users, whether registered or unregistered.",
			"We collect information you provide directly to us, such as your name, email address, username, password, "
			+ "profile photo, and any content you publish, comment, or share on the platform. We also automatically "
			+ "collect certain technical information when you use the Service," 
			+ "including your IP address, browser type, "
			+ "device identifiers, operating system, referring URLs, and pages viewed, through the use of cookies, log "
			+ "files, and similar tracking technologies.",
			"We use the information we collect to operate, maintain, and" 
			+ "improve the Service; to create and manage your "
			+ "account; to personalize your feed and recommendations; to communicate with you about updates, security "
			+ "alerts, and support requests; to detect, prevent, and address" 
			+ "fraud, abuse, and technical issues; and to "
			+ "comply with our legal obligations.",
			"Where required by applicable law, we process your personal" 
			+ "data on the basis of your consent, the necessity "
			+ "of processing to perform our contract with you, our legitimate interests in operating and improving the "
			+ "Service, or compliance with a legal obligation. You may withdraw your consent at any time by contacting "
			+ "us, without affecting the lawfulness of processing carried out before withdrawal.",
			"We do not sell your personal data. We may share your information with third-party service providers who "
			+ "perform services on our behalf (such as hosting, analytics, and customer support), with other users to "
			+ "the extent you choose to make content public, or when required by law, legal process, or to protect the "
			+ "rights, property, and safety of PostLink, our users, or the public.",
			"We retain your personal data for as long as your account remains active or as needed to provide you with "
			+ "the Service. If you delete your account, we will delete or anonymize your personal data within a "
			+ "reasonable period, except where we are required to retain it to comply with legal, tax, or accounting "
			+ "obligations, or to resolve disputes.",
			"Depending on your jurisdiction, you may have the" 
			+ "right to access, correct, update, or delete your personal "
			+ "data, to object to or restrict certain processing, to receive a copy of your data in a portable format, "
			+ "and to lodge a complaint with a data protection authority. To exercise any of these rights, please "
			+ "contact us at privacy@postlink.com.",
			"We implement administrative, technical, and physical safeguards" 
			+"designed to protect your personal data from "
			+ "unauthorized access, alteration, disclosure, or destruction, including encryption in transit and at "
			+ "rest, access controls, and regular security assessments. However, no method of transmission or storage "
			+ "is completely secure, and we cannot guarantee absolute security.",
			"The Service is not directed to individuals under the age of 16, and we do not knowingly collect personal "
			+ "data from children under 16. If we become aware that we have collected personal data from a child under "
			+ "16 without verified parental consent, we will take steps to delete such information.",
			"We may update this Privacy Policy from time to time to reflect changes in our practices or for legal, "
			+ "operational, or regulatory reasons. We will notify you of material" 
			+ "changes by posting the updated policy "
			+ "on this page and updating the effective date. Your continued use of the Service after such changes "
			+ "constitutes your acceptance of the revised policy.",
			"If you have any questions or concerns about this Privacy Policy or our data practices, please contact us "
			+ "at privacy@postlink.com or write to us at 42 Peterburgskaya Street, Office 12, Moscow, 127018, Russia.",
		],
	},
	"personal-data-policy": {
		title: "Политика обработки персональных данных / Personal Data Processing Policy",
		content: [
			"Настоящая Политика обработки персональных данных (далее — «Политика») принята PostLink, Inc. "
			+ "(далее — «Оператор») в соответствии с применимым законодательством о защите персональных данных "
			+ "и определяет политику Оператора в отношении обработки персональных данных пользователей "
			+ "платформы PostLink (далее — «Сервис»). Настоящая Политика распространяется на все "
			+ "персональные данные, которые Оператор может получить о физических лицах, использующих Сервис.",
			"Для целей настоящей Политики: «персональные данные» — любая информация, "
			+ "прямо или косвенно относящаяся к определённому или определяемому "
			+ "физическому лицу (далее — «субъект персональных данных»); "
			+ "«обработка персональных данных» — любое действие или совокупность действий, "
			+ "совершаемых с персональными данными, с использованием средств автоматизации "
			+ "или без их использования, включая сбор, запись, систематизацию, накопление, "
			+ "хранение, уточнение, извлечение, использование, передачу, блокирование, "
			+ "удаление и уничтожение персональных данных; «оператор» — лицо, "
			+ "которое определяет цели и средства обработки персональных данных.",
			"Оператор осуществляет обработку персональных данных на законной "
			+ "и справедливой основе, ограничивая обработку достижением конкретных, "
			+ "заранее определённых и законных целей, указанных при сборе данных. "
			+ "Оператор не допускает объединения баз данных, содержащих персональные данные, "
			+ "обработка которых осуществляется в целях, несовместимых между собой, "
			+ "и обеспечивает соответствие объёма и содержания обрабатываемых "
			+ "персональных данных заявленным целям обработки.",
			"Оператор обрабатывает следующие категории персональных данных: "
			+ "идентификационные данные (фамилия, имя, имя пользователя, "
			+ "адрес электронной почты); учётные данные для доступа к аккаунту; "
			+ "данные профиля, добровольно предоставленные пользователем "
			+ "(аватар, биография, ссылки); контент, опубликованный пользователем; "
			+ "технические данные (IP-адрес, идентификаторы устройства и браузера, "
			+ "файлы cookie); а также данные переписки, возникающие при обращении "
			+ "в службу поддержки.",
			"Обработка персональных данных осуществляется в следующих целях: регистрация и аутентификация "
			+ "пользователей; предоставление доступа к функциональности Сервиса; персонализация контента и "
			+ "рекомендаций; обеспечение безопасности Сервиса и предотвращение мошеннических действий; "
			+ "исполнение обязательств по пользовательскому соглашению; а также соблюдение требований "
			+ "применимого законодательства.",
			"Обработка персональных данных осуществляется на основании согласия субъекта персональных данных, "
			+ "предоставленного посредством регистрации на Сервисе и принятия настоящей Политики, а также, "
			+ "если применимо, на основании исполнения договора, стороной которого является субъект "
			+ "персональных данных, либо исполнения юридической обязанности, возложенной на Оператора.",
			"Персональные данные хранятся не дольше, чем этого требуют цели обработки, если иной срок "
			+ "хранения не установлен законом. Персональные данные хранятся на серверах, расположенных "
			+ "в дата-центрах, соответствующих применимым требованиям безопасности. По достижении целей "
			+ "обработки либо в случае отзыва согласия персональные данные подлежат уничтожению или "
			+ "обезличиванию, если иное не требуется законом.",
			"Оператор вправе передавать персональные данные на серверы или сторонним поставщикам услуг, "
			+ "расположенным за пределами страны проживания субъекта персональных данных, для целей, "
			+ "указанных в настоящей Политике, при условии, что такие получатели обеспечивают надлежащий "
			+ "уровень защиты персональных данных в соответствии с применимым законодательством.",
			"Субъект персональных данных имеет право получать информацию, касающуюся обработки его "
			+ "персональных данных, требовать уточнения, блокирования или уничтожения своих персональных "
			+ "данных в случае, если они являются неполными, устаревшими, неточными, незаконно полученными "
			+ "либо не являются необходимыми для заявленной цели обработки, а также вправе в любой момент "
			+ "отозвать согласие на обработку персональных данных, направив соответствующее письменное "
			+ "обращение Оператору.",
			"Оператор принимает правовые, организационные и технические меры, необходимые для защиты "
			+ "персональных данных от неправомерного или случайного доступа к ним, уничтожения, изменения, "
			+ "блокирования, копирования, распространения и иных неправомерных действий, включая назначение "
			+ "лица, ответственного за организацию обработки персональных данных, и ограничение доступа "
			+ "к персональным данным.",
			"Настоящая Политика может быть изменена Оператором в любое время без предварительного уведомления "
			+ "путём публикации обновлённой версии на данной странице. Действующая редакция настоящей "
			+ "Политики всегда доступна по адресу postlink.com/personal-data-policy. По вопросам, связанным "
			+ "с настоящей Политикой, обращайтесь по адресу privacy@postlink.com.",
			"Ниже приведён текст настоящей Политики обработки персональных данных на английском языке. "
			+ "The English-language version of this Personal Data Processing Policy follows below.",
			"This Personal Data Processing Policy (the \"Policy\") has been adopted by PostLink, Inc. "
			+ "(the \"Operator\") in accordance with applicable personal data protection legislation "
			+ "and defines the Operator's policy with respect to the processing of personal data of users "
			+ "of the PostLink platform (the \"Service\"). This Policy applies to all personal data that "
			+ "the Operator may obtain about individuals who use the Service.",
			"For the purposes of this Policy, \"personal data\" means any information relating directly or "
			+ "indirectly to an identified or identifiable individual (the \"data subject\"); "
			+ "\"processing of personal data\" means any action or set of actions performed with personal data, "
			+ "whether automated or not, including collection, recording, systematization, storage, adaptation, "
			+ "retrieval, use, disclosure, blocking, erasure, and destruction; \"operator\" means the entity "
			+ "that determines the purposes and means of processing personal data.",
			"The Operator processes personal data on a lawful and fair basis, limiting processing to the "
			+ "specific, explicit, and legitimate purposes stated at the time of collection. The Operator "
			+ "does not combine databases containing personal data processed for incompatible purposes and "
			+ "ensures that the volume and content of personal data processed corresponds to the stated "
			+ "purposes of processing.",
			"The Operator processes the following categories of personal data: identification data "
			+ "(full name, username, email address); account credentials; profile information voluntarily "
			+ "provided by the user (avatar, biography, links); content published by the user; technical data "
			+ "(IP address, device and browser identifiers, cookies); and communication data arising from "
			+ "correspondence with support.",
			"Personal data is processed for the following purposes: registration and authentication of users; "
			+ "provision of access to the functionality of the Service; personalization of content and "
			+ "recommendations; ensuring the security of the Service and prevention of fraudulent activity; "
			+ "fulfillment of obligations under the user agreement; and compliance with requirements of "
			+ "applicable law.",
			"The processing of personal data is carried out on the basis of the consent of the data subject, "
			+ "given by way of registration on the Service and acceptance of this Policy, as well as, "
			+ "where applicable, on the basis of performance of a contract to which the data subject is a party "
			+ "or compliance with a legal obligation to which the Operator is subject.",
			"Personal data is stored for no longer than required by the purposes of processing, unless a longer "
			+ "retention period is required by law. Personal data is stored on servers located in data centers "
			+ "that meet applicable security requirements. Upon achievement of the purposes of processing or "
			+ "withdrawal of consent, personal data is subject to destruction or depersonalization, unless "
			+ "further storage is required by law.",
			"The Operator may transfer personal data to servers or service providers located outside the data "
			+ "subject's country of residence for the purposes described in this Policy, provided that such "
			+ "recipients ensure an adequate level of protection of personal data consistent with applicable law.",
			"The data subject has the right to receive information regarding the processing of their personal "
			+ "data, to request clarification, blocking, or destruction of their personal data if it is "
			+ "incomplete, outdated, inaccurate, unlawfully obtained, or is not necessary for the stated "
			+ "purpose of processing, and to withdraw consent to the processing of personal data at any time "
			+ "by submitting a written request to the Operator.",
			"The Operator implements legal, organizational, and technical measures necessary to protect "
			+ "personal data from unauthorized or accidental access, destruction, modification, blocking, "
			+ "copying, distribution, and other unlawful actions, including the appointment of a person "
			+ "responsible for organizing the processing of personal data and restriction of access to "
			+ "personal data.",
			"This Policy may be revised by the Operator at any time without prior notice by publishing the "
			+ "updated version on this page. The current version of this Policy is always available at "
			+ "postlink.com/personal-data-policy. Inquiries regarding this Policy should be directed to "
			+ "privacy@postlink.com.",
		],
	},
	"cookie-policy": cookiePolicy.en,
	guidelines: {
		title: "Community Guidelines",
		content: [
			"Our community thrives on respect, kindness, and constructive dialogue. "
			+ "Please follow these guidelines to ensure a positive experience for everyone.",
			"Be respectful and considerate. Do not post hate speech, harassment, or offensive content. "
			+ "Keep discussions on topic and avoid spamming.",
			"If you see any content that violates these guidelines, please report it to our moderation team. "
			+ "We appreciate your help in keeping PostLink safe.",
		],
	},
	contact: {
		title: "Contact Us",
		content: [
			"We'd love to hear from you! Whether you have a question, suggestion, or feedback, "
			+ "feel free to reach out to us.",
			"Email: support@postlink.com",
			"Address: 42 Peterburgskaya Street, Office 12, Moscow, 127018, Russia",
			"We aim to respond to all inquiries within 24 hours. Thank you for your interest in PostLink.",
		],
	},
}

export type PageContentKey = keyof typeof pageContent

// Переведённые страницы: язык выбирается по локали браузера, как в попапе
// cookie. Остальные страницы пока одноязычные и берутся из pageContent как есть.
const localizedPages: Partial<Record<PageContentKey, Record<AppLocale, IInfoPageContent>>> = {
	"cookie-policy": cookiePolicy,
}

export const resolveInfoPageContent = (key: PageContentKey): IInfoPageContent => {
	const localized = localizedPages[key]

	return localized ? localized[resolveLocale()] : pageContent[key]
}