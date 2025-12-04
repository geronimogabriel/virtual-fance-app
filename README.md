📱 Cerca Virtual – App Mobile (React Native)

Aplicativo móvel criado com React Native + Expo, responsável por exibir o mapa com os dispositivos, receber alertas e permitir criar cercas virtuais.

🔧 Tecnologias utilizadas

React Native (Expo)

expo-router

React Native Maps

WebSocket

AsyncStorage

Tailwind (NativeWind)

📱 Funcionalidades

Listagem dos dispositivos ativos

Mapa em tempo real com atualização via WebSocket

Exibição da cerca virtual

Geração de alerta quando o animal sai da área

Histórico básico de eventos

Interface simples para uso em campo

📂 Estrutura do projeto
```bash
/app
 ├── (tabs)
 │     ├── mapa.tsx
 │     ├── dispositivos.tsx
 │     └── configuracoes.tsx
 ├── components
 │     ├── DeviceCard.tsx
 │     ├── MapView.tsx
 │     └── AlertBadge.tsx
 ├── services
 │     ├── api.ts
 │     └── websocket.ts
 ├── utils
 │     └── geofence.ts
 └── assets
```
🚀 Como executar
1. Clonar
```bash
git clone https://github.com/usuario/cerca-virtual-app
cd cerca-virtual-app
```

3. Instalar dependências
```bash
npm install
```

5. Rodar
```bash
npx expo start
```

🔌 Configuração da API

No arquivo .env ou dentro de /services/api.ts:

```env
export const API_URL = "http://SEU_IP:3000";
export const WS_URL = "ws://SEU_IP:3001";
```
