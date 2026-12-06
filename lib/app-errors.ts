import { authFeedbackText } from "./auth-feedback.ts";
import type { ErrorLanguage } from "./error-language.ts";

const translations: Record<string, readonly [string, string]> = {
  "Não foi possível concluir a ação": ["We couldn't complete the action.", "No pudimos completar la acción."],
  "Não autorizado": ["Sign in to continue.", "Inicia sesión para continuar."],
  "Informe um link de produto válido": ["Enter a valid product link.", "Ingresa un enlace de producto válido."],
  "Informe um link público de uma loja": ["Enter a public store link.", "Ingresa un enlace público de una tienda."],
  "O destino informado não é público": ["Enter a link that can be opened publicly.", "Ingresa un enlace al que se pueda acceder públicamente."],
  "A loja não retornou uma página de produto compatível": ["This store didn't return a supported product page.", "La tienda no devolvió una página de producto compatible."],
  "A página da loja é grande demais para consultar": ["The store page is too large to check.", "La página de la tienda es demasiado grande para consultarla."],
  "O link da loja está incompleto": ["The store link is incomplete.", "El enlace de la tienda está incompleto."],
  "Não consegui abrir a página da loja agora": ["We couldn't open the store page right now.", "No pudimos abrir la página de la tienda en este momento."],
  "O link fez redirecionamentos demais": ["The product link redirects too many times.", "El enlace del producto tiene demasiadas redirecciones."],
  "Não consegui consultar a loja": ["We couldn't check the store.", "No pudimos consultar la tienda."],
  "Informe o nome da peça, o preço e o nome da loja ou da pessoa": ["Enter the part name, price, and the name of the store or seller.", "Ingresa el nombre de la pieza, el precio y el nombre de la tienda o del vendedor."],
  "Falha ao salvar a peça": ["We couldn't save the part.", "No pudimos guardar la pieza."],
  "Não foi possível atualizar a peça": ["We couldn't update the part.", "No pudimos actualizar la pieza."],
  "Não foi possível atualizar o preço": ["We couldn't update the price.", "No pudimos actualizar el precio."],
  "Informe um custo válido em reais": ["Enter a valid amount in Brazilian reais.", "Ingresa un importe válido en reales brasileños."],
  "Informe o valor pago e a quilometragem": ["Enter the amount paid and the odometer reading.", "Ingresa el importe pagado y el kilometraje."],
  "Não foi possível reabrir o serviço": ["We couldn't reopen the service.", "No pudimos reabrir el servicio."],
  "Não foi possível concluir o serviço": ["We couldn't complete the service.", "No pudimos completar el servicio."],
  "Não foi possível salvar a preferência": ["We couldn't save this preference.", "No pudimos guardar esta preferencia."],
  "Falha ao carregar": ["We couldn't load the data.", "No pudimos cargar los datos."],
  "Falha ao salvar": ["We couldn't save your changes.", "No pudimos guardar los cambios."],
  "Não foi possível sair da conta. Tente novamente": ["We couldn't sign you out. Try again.", "No pudimos cerrar tu sesión. Inténtalo de nuevo."],
  "Não foi possível encerrar as sessões. Tente novamente": ["We couldn't end the other sessions. Try again.", "No pudimos cerrar las otras sesiones. Inténtalo de nuevo."],
  "Não foi possível sair. Tente novamente": ["We couldn't sign you out. Try again.", "No pudimos cerrar tu sesión. Inténtalo de nuevo."],
  "A foto ficou grande demais. Tente uma imagem menor": ["The photo is too large. Try a smaller image.", "La foto es demasiado grande. Prueba una imagen más pequeña."],
  "Escolha uma imagem JPG, PNG ou WEBP de até 20 MB": ["Choose a JPG, PNG, or WEBP image up to 20 MB.", "Selecciona una imagen JPG, PNG o WEBP de hasta 20 MB."],
  "Escolha uma foto de até 20 MB": ["Choose a photo up to 20 MB.", "Selecciona una foto de hasta 20 MB."],
  "Não foi possível abrir a foto. Tente JPG, PNG ou WEBP": ["We couldn't open the photo. Try JPG, PNG, or WEBP.", "No pudimos abrir la foto. Prueba JPG, PNG o WEBP."],
  "Não foi possível abrir a foto neste navegador": ["We couldn't open the photo in this browser.", "No pudimos abrir la foto en este navegador."],
  "Não foi possível abrir a foto": ["We couldn't open the photo.", "No pudimos abrir la foto."],
  "Não consegui abrir a foto": ["We couldn't open the photo.", "No pudimos abrir la foto."],
  "Não consegui recortar esta foto. O original foi mantido. Tente uma imagem mais iluminada": ["We couldn't remove the background. Try a better-lit image.", "No pudimos quitar el fondo. Prueba una imagen con mejor iluminación."],
  "Escolha um PDF de até 2,5 MB": ["Choose a PDF up to 2.5 MB.", "Selecciona un PDF de hasta 2,5 MB."],
  "Não foi possível anexar o comprovante": ["We couldn't attach the receipt.", "No pudimos adjuntar el comprobante."],
  "Não foi possível remover o comprovante": ["We couldn't remove the receipt.", "No pudimos eliminar el comprobante."],
  "O catálogo da Motul está indisponível": ["The Motul catalog is unavailable.", "El catálogo de Motul no está disponible."],
  "Falha na consulta": ["We couldn't complete the search.", "No pudimos completar la consulta."],
  "Este navegador não oferece avisos com o app fechado": ["This browser doesn't support notifications while the app is closed.", "Este navegador no admite avisos con la aplicación cerrada."],
  "No iPhone ou iPad, adicione o MyCar à Tela de Início e abra pelo ícone para ativar os avisos": ["On iPhone or iPad, add MyCar to the Home Screen and open it from its icon to enable notifications.", "En iPhone o iPad, añade MyCar a la pantalla de inicio y ábrelo desde su icono para activar los avisos."],
  "Permita notificações nas configurações do navegador e tente novamente": ["Allow notifications in your browser settings and try again.", "Permite las notificaciones en la configuración de tu navegador e inténtalo de nuevo."],
  "Avisos indisponíveis": ["Notifications are unavailable.", "Los avisos no están disponibles."],
  "Não foi possível atualizar os avisos deste dispositivo": ["We couldn't update notifications on this device.", "No pudimos actualizar los avisos en este dispositivo."],
  "Não foi possível atualizar os avisos": ["We couldn't update notifications.", "No pudimos actualizar los avisos."],
  "Escolha o tipo de perfil": ["Choose a profile type.", "Selecciona un tipo de perfil."],
  "Confira o nome, a descrição e o link público do perfil": ["Check the profile name, bio, and public link.", "Revisa el nombre, la presentación y el enlace público del perfil."],
  "Confira o nome, a descrição e o link público da página": ["Check the page name, bio, and public link.", "Revisa el nombre, la presentación y el enlace público de la página."],
  "Não foi possível salvar as alterações": ["We couldn't save the changes.", "No pudimos guardar los cambios."],
  "Publicação indisponível": ["The post is unavailable.", "La publicación no está disponible."],
  "Comentário indisponível": ["The comment is unavailable.", "El comentario no está disponible."],
  "Suas interações na Comunidade estão suspensas temporariamente": ["Your Community interactions are temporarily suspended.", "Tus interacciones en la Comunidad están suspendidas temporalmente."],
  "Não foi possível enviar a denúncia": ["We couldn't submit the report.", "No pudimos enviar la denuncia."],
  "Não foi possível enviar a denúncia. Tente novamente": ["We couldn't submit the report. Try again.", "No pudimos enviar la denuncia. Inténtalo de nuevo."],
  "Escolha um tipo de denúncia válido": ["Choose a valid report category.", "Selecciona un tipo de denuncia válido."],
  "Acesso reservado à equipe": ["Access is restricted to the moderation team.", "El acceso está reservado al equipo de moderación."],
  "Confirme sua chave de acesso": ["Confirm your passkey.", "Confirma tu llave de acceso."],
  "O código de configuração é inválido ou expirou": ["The setup code is invalid or has expired.", "El código de configuración no es válido o caducó."],
  "O código de configuração expirou ou já foi usado": ["The setup code has expired or was already used.", "El código de configuración caducó o ya se usó."],
  "Abra a Gestão pelo endereço oficial do MyCar para usar sua chave": ["Open Management on the official MyCar address to use your passkey.", "Abre Gestión desde la dirección oficial de MyCar para usar tu llave de acceso."],
  "Abra o MyCar em um navegador que aceite chaves de acesso, como Safari ou Chrome": ["Open MyCar in a browser that supports passkeys, such as Safari or Chrome.", "Abre MyCar en un navegador compatible con llaves de acceso, como Safari o Chrome."],
  "A confirmação da chave foi interrompida. Tente novamente": ["Passkey verification was interrupted. Try again.", "La verificación de la llave se interrumpió. Inténtalo de nuevo."],
  "Não foi possível carregar as denúncias": ["We couldn't load the reports.", "No pudimos cargar las denuncias."],
  "Confira as datas. A data final deve ser igual ou posterior à inicial": ["Check the dates. The end date must be on or after the start date.", "Revisa las fechas. La fecha final debe ser igual o posterior a la inicial."],
  "Confira os filtros e use uma data final igual ou posterior à inicial": ["Check the filters and choose an end date on or after the start date.", "Revisa los filtros y elige una fecha final igual o posterior a la inicial."],
  "Não foi possível consultar os pedidos": ["We couldn't load the requests.", "No pudimos cargar las solicitudes."],
  "Não foi possível enviar o pedido": ["We couldn't submit the request.", "No pudimos enviar la solicitud."],
  "Já existe um pedido deste tipo em andamento. Acompanhe-o pelo protocolo": ["A request of this type is already open. Follow it using its reference number.", "Ya hay una solicitud de este tipo en curso. Puedes seguirla con su número de referencia."],
  "Leia os documentos atuais e confirme os campos": ["Read the current documents and check the boxes.", "Lee los documentos vigentes y marca las casillas."],
  "Leia os dois documentos e confirme os campos para continuar": ["Read both documents and check the boxes to continue.", "Lee ambos documentos y marca las casillas para continuar."],
  "Não foi possível registrar o aceite. Tente novamente": ["We couldn't record your acceptance. Try again.", "No pudimos registrar tu aceptación. Inténtalo de nuevo."],
};

export function appErrorText(message: string, language: ErrorLanguage) {
  if (/\b(?:failed to fetch|load failed|networkerror|network request failed)\b/i.test(message)) {
    return authFeedbackText("connection", language);
  }
  if (language === "pt-BR") return message;
  const index = language === "en" ? 0 : 1;
  const key = message.trim().replace(/[.!…]+$/, "");
  if (/^Revise .+ para retirar os xingamentos\.$/.test(message)) {
    return ["Remove offensive language and try again.", "Elimina el lenguaje ofensivo y vuelve a intentarlo."][index];
  }
  return Object.hasOwn(translations, key) ? translations[key][index] : authFeedbackText("retry", language);
}
