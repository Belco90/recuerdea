import { AppShell } from '#/components/AppShell'
import { HomeWeekView } from '#/components/HomeWeekView'
import { HomeSkeleton } from '#/components/RouteSkeletons'
import { Topbar } from '#/components/Topbar'
import { getServerUser } from '#/lib/auth/auth'
import { getWeekMemories } from '#/lib/memories/pcloud'
import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
	beforeLoad: async () => {
		const user = await getServerUser()
		if (!user) {
			throw redirect({ to: '/login' })
		}
		return { user }
	},
	loader: async () => ({ week: await getWeekMemories() }),
	pendingComponent: HomeSkeleton,
	component: Home,
})

function Home() {
	const { week } = Route.useLoaderData()

	return (
		<AppShell>
			<Topbar />
			<HomeWeekView week={week} />
		</AppShell>
	)
}
