# Cerca Virtual: aplicativo

Aplicativo que mostra no mapa, em tempo real, animais rastreados por GPS e avisa quando um deles sai da área definida.

Faz parte do meu TCC na UNIP (2025), desenvolvido individualmente em três partes: [API](https://github.com/geronimogabriel/virtual-fance-api), **aplicativo** (este repositório) e [firmware](https://github.com/geronimogabriel/virtual-fance-firmware).

**Tecnologias:** React Native, Expo, TypeScript, Expo Router, React Native Maps, Socket.IO, Expo Notifications

## O que o app faz

**Mapa**
- Mostra a posição de cada animal e o caminho percorrido, com as últimas 50 posições
- Cria uma cerca com toques no mapa: marque 3 ou mais pontos e dê um nome
- Avisa quando um animal sai da área ou volta para ela
- Destaca em vermelho os animais que estão fora da cerca

**Eventos**
- Lista as últimas 100 leituras recebidas, com posição, velocidade e bateria
- Filtra as leituras por animal

Com o app conectado, é ele que verifica as cercas. Sem nenhum app conectado, a API assume a verificação e envia uma notificação push.

## Como rodar

Você precisa de:
- Node.js 20.19 ou mais recente
- Android Studio ou Xcode
- a [API](https://github.com/geronimogabriel/virtual-fance-api) em execução, na mesma rede do celular

**1. Instale**

```bash
git clone https://github.com/geronimogabriel/virtual-fance-app.git
cd virtual-fance-app
npm install
```

**2. Informe o endereço da API**

Troque `172.20.10.2` pelo IP do computador que roda a API em:
- `app/(tabs)/index.tsx` (`SOCKET_URL` e `API_URL`)
- `app/(tabs)/lista.tsx` (`SOCKET_URL`)

**3. No Android, configure o mapa**

O mapa usa o Google Maps e precisa de uma chave de API sua em `android/app/src/main/AndroidManifest.xml`, com o nome `com.google.android.geo.API_KEY`. O [guia do Expo](https://docs.expo.dev/versions/latest/sdk/map-view) mostra como criar a chave. Não a envie ao GitHub.

**4. Abra o app**

```bash
npm run android
# ou
npm run ios
```

O mapa aparece depois da primeira posição recebida. Para testar sem o dispositivo, envie uma posição com o [exemplo da API](https://github.com/geronimogabriel/virtual-fance-api#teste-sem-o-dispositivo).

## Estrutura

```
app/(tabs)/index.tsx    mapa, cercas e alertas
app/(tabs)/lista.tsx    lista de leituras
components/             marcador animado e outros componentes
hooks/  utils/          início da separação da lógica do mapa, ainda não usado nas telas
```

## Limitações e próximos passos

Este é um protótipo acadêmico, ainda não preparado para produção.

- [ ] Mover o endereço da API para uma variável de ambiente
- [ ] Dividir a tela do mapa, que hoje concentra quase toda a lógica
- [ ] Escolher quais animais cada cerca monitora: hoje ela inclui todos os visíveis no mapa
- [ ] Registrar o token de notificação na API, hoje copiado à mão
- [ ] Criar testes automatizados
