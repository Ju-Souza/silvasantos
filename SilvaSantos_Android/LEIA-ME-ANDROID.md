# Silva Santos – Gestão de Clientes (Android)

Mesma interface do programa de computador, funcionando 100% no celular, sem internet.
Os dados ficam no próprio aparelho. Importa Excel (.xlsx) e CSV; exporta Excel e backup (.json).

## Gerar o APK sem instalar nada no seu computador (recomendado)

1. Crie uma conta gratuita em github.com e um repositório novo (pode ser **privado**).
2. Envie **todo o conteúdo desta pasta** para o repositório (botão *Add file → Upload files*).
   Atenção: a pasta oculta `.github` precisa ir junto (ela contém a receita do build).
3. No repositório, abra a aba **Actions → Gerar APK → Run workflow**.
4. Em uns 5 a 10 minutos, abra a execução concluída e baixe **SilvaSantos-APK** (um .zip com o `app-debug.apk`).
5. Passe o `app-debug.apk` para o celular (WhatsApp, e-mail, Drive ou cabo) e toque nele para instalar.
   O Android pedirá para permitir a instalação de "fontes desconhecidas" para aquele aplicativo (Arquivos, Chrome, etc.).

## Gerar o APK no seu computador (alternativa)

Requisitos: Node 18+, JDK 17 e Android SDK (vem com o Android Studio; defina `ANDROID_HOME`).

```
npm install
npm run build:apk
```
O arquivo sai em `android/app/build/outputs/apk/debug/app-debug.apk`.

## Observações importantes

- **Faça backup.** Se desinstalar o app ou limpar os dados dele, os cadastros somem. Use *Backup* no menu e guarde o arquivo
  no Drive ou envie para você mesmo. O backup (.json) é o mesmo do programa de computador: dá para levar os dados de um para o outro.
- **Apólice em PDF/imagem:** na ficha do cliente, seção *Apólice e documentos* (ou o atalho *Apólice* no topo). Aceita PDF, JPEG e PNG até 20 MB.
  Fotos abrem na tela; PDFs abrem no leitor de PDF do celular. Os anexos ficam no aparelho e entram no backup se você marcar *Incluir anexos*
  (o arquivo de backup fica grande se houver muitos PDFs).
- **Access (.accdb/.mdb)** não abre no celular. No computador, exporte a tabela para Excel e importe o .xlsx aqui.
- Este APK é de teste (assinado com chave de debug), ideal para instalar direto no aparelho. Para publicar na Play Store é preciso
  gerar um pacote assinado com sua própria chave (posso preparar).
- Exportações abrem o menu de compartilhamento do Android: escolha *Salvar no Drive*, *Arquivos* ou envie por WhatsApp/e-mail.
- Botão **Voltar** do Android fecha a ficha do cliente aberta.
