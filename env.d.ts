declare global {
    namespace NodeJS {
        interface ProcessEnv {
            NEXT_PUBLIC_FIREBASE_APIKEY: string
            NEXT_PUBLIC_FIREBASE_AUTHDOMAIN: string
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: string
            NEXT_PUBLIC_FIREBASE_STORAGEBUCKET: string
            NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: string
            NEXT_PUBLIC_FIREBASE_APP_ID: string
            NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: string
            FIREBASE_CLIENT_EMAIL: string
            FIREBASE_PRIVATE_KEY: string
            GOOGLE_CLIENT_ID: string
            GOOGLE_CLIENT_SECRET: string
            DISCORD_CLIENT_ID: string
            DISCORD_CLIENT_SECRET: string
            NEXTAUTH_SECRET: string
            NEXTAUTH_URL: string
            NEXTAUTH_URL_INTERNAL: string
            SOCKET_SERVER_PORT: string
            PUSHER_APP_ID: string
            PUSHER_SECRET: string
            NEXT_PUBLIC_PUSHER_KEY: string
            NEXT_PUBLIC_API_KEY: string
            NEXT_PUBLIC_REALM_APP_ID: string
            NEXT_PUBLIC_NODE_ENV: 'development' | 'production'
            PUSHER_CLUSTER: string
            ADMIN_PASSWORD: string
            ADMIN_EMAIL: string
            PUSHER_KEY: string
            /** Origens extras aceitas pelo CORS da API, separadas por vírgula */
            ALLOWED_ORIGINS?: string
            /** Chave secreta (≥ 32 caracteres) para automações chamarem rotas /api/admin via header x-api-key */
            INTERNAL_API_KEY?: string
            /** Chave (≥ 32 caracteres) do endpoint MCP remoto `/api/mcp`, separada da INTERNAL_API_KEY. Sem ela o endpoint responde 404 */
            MCP_API_KEY?: string
            /** Chave antiga do MCP, aceita durante a rotação */
            MCP_API_KEY_PREVIOUS?: string
            /** IDs ou códigos de campanha (vírgula) que o MCP alcança. Vazio = nenhuma */
            MCP_ALLOWED_CAMPAIGNS?: string
            /** "true" desliga as ferramentas do MCP que gravam */
            MCP_READ_ONLY?: string
            /** "true" para o navegador usar os emuladores locais do Firebase (Firestore :8080, Auth :9099) */
            NEXT_PUBLIC_FIREBASE_EMULATORS?: string
            VERCEL_URL?: string
            VERCEL_PROJECT_PRODUCTION_URL?: string
        }
    }
}

export {}
