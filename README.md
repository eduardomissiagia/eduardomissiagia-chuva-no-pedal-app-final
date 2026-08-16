# Chuva no Pedal — V2

V2 da Web App/PWA com previsão meteorológica real ao longo do trajeto.

## O que entrou na V2
- Geocodificação dos dois endereços.
- Cálculo de rota usando dados do OpenStreetMap/OSRM.
- Previsão real do Open-Meteo para vários pontos ao longo da rota.
- Probabilidade de precipitação, precipitação, chuva, temperatura e vento.
- Risco geral e recomendação.
- Mapa com o trajeto colorido por risco.
- Atualização ao mudar o horário de saída.
- PWA preparada para "Adicionar à tela inicial".

## APIs usadas
- Open-Meteo Geocoding + Forecast.
- OSRM para rota.
- OpenStreetMap para mapa.

## Observações
1. A V2 calcula o horário de cada ponto usando o tempo configurado pelo usuário (30 min).
2. A previsão meteorológica consultada é horária; portanto, a V2 usa o horário mais próximo da passagem prevista por cada ponto.
3. Para uma aplicação pública/comercial, recomenda-se colocar um backend/proxy e revisar limites/políticas dos serviços públicos.
4. O Nominatim público não é usado nesta V2; a geocodificação é feita pelo endpoint de geocoding do Open-Meteo.

## Como testar
Sirva a pasta por HTTPS (PWA) ou use um servidor local durante o desenvolvimento. Abra `index.html` em um servidor, não por `file://`, para que o Service Worker/PWA funcione.

Exemplo:
`python -m http.server 8080`

Depois acesse:
`http://localhost:8080`

Para instalar no Android, publique em HTTPS, abra no Chrome e use "Adicionar à tela inicial".


## V2.2
- Tempo do trajeto preenchido pelo usuário.
- Botão “Trocar percurso” para inverter saída e chegada.
- Geocodificação atualizada para melhorar endereços com número.


## V2.5
- Campo de data visível e editável.
- Botão "Melhor horário" funcional.
- Análise automática dos próximos 90 minutos, em intervalos de 10 minutos.
- O horário encontrado é aplicado ao campo de saída e a previsão é atualizada.
- Service Worker versionado para evitar cache da versão anterior.
