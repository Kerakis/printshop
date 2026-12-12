import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'printshop',
		compatibilityDate: '2024-12-16',
		env: {
			ASSETS: bindings.assets(),
			// Remote in local dev because the database is too large to mirror locally. Read-only here.
			MTG_CARDS_DB: bindings.d1({
				name: 'mtg-cards-db',
				id: '1042c0e6-9193-4ba6-bfc0-5169bc18ed02',
				dev: { remote: true }
			}),
			MOXFIELD_USER_AGENT: bindings.secretsStoreSecret({
				storeId: '45b0b97ea80641a1a8f5868478f58b6c',
				secretName: 'Moxfield-User-Agent'
			})
		}
	}
});
