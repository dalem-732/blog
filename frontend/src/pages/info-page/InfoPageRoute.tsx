import { InfoPage } from "./InfoPage"
import { resolveInfoPageContent, type PageContentKey } from "./content"

type InfoPageRouteProps = {
	pageKey: PageContentKey
}

const InfoPageRoute = ({ pageKey }: InfoPageRouteProps) => (
	<InfoPage {...resolveInfoPageContent(pageKey)} />
)

export default InfoPageRoute
