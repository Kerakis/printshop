import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	MOXFIELD_USER_AGENT_DEV: {
		description:
			'Local dev only (.env). Production uses the MOXFIELD_USER_AGENT Secrets Store binding',
		schema: (value) => value
	}
});
