// Un botón de WhatsApp por contacto; el envío siempre lo confirma la persona.
import { Contact, contactLabel } from '../lib/family';
import { openExternal, whatsappLink } from '../lib/links';
import { Button } from './ui';

export default function ContactButtons({ contacts, text }: { contacts: Contact[]; text: string }) {
  if (!contacts.length) {
    return <Button title="Elegir contacto en WhatsApp" onPress={() => openExternal(whatsappLink(text))} />;
  }
  return (
    <>
      {contacts.map((c) => (
        <Button key={c.phone} title={`Enviar a ${contactLabel(c)}`} onPress={() => openExternal(whatsappLink(text, c.phone))} />
      ))}
    </>
  );
}
