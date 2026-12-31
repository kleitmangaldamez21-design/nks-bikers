import { useState } from 'react';
import { ScrollView } from 'react-native';
import Chips from '../components/Chips';
import Feed from '../components/community/Feed';
import Gallery from '../components/community/Gallery';
import Places from '../components/community/Places';
import Ranking from '../components/community/Ranking';
import SharedRoutes from '../components/community/SharedRoutes';
import { s } from '../components/ui';

const SECTIONS = { wall: Feed, ranking: Ranking, routes: SharedRoutes, places: Places, photos: Gallery };
type Section = keyof typeof SECTIONS;

export default function CommunityScreen() {
  const [section, setSection] = useState<Section>('wall');
  const Content = SECTIONS[section];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Chips<Section> value={section} onChange={setSection}
        options={[['wall', 'Muro'], ['ranking', 'Ranking'], ['routes', 'Rutas'], ['places', 'Lugares'], ['photos', 'Fotos']]} />
      <Content />
    </ScrollView>
  );
}
