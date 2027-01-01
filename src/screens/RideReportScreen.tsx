import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Card, Notice, errorText, s } from '../components/ui';
import { downloadText, printHtml } from '../lib/download';
import { INCIDENTS } from '../lib/family';
import { RideReport, clock, counts, day, eventText, outcome, rideReportCsv, rideReportHtml } from '../lib/rideReport';
import type { RootStack } from '../navigation';
import { loadReport } from '../services/groupRide';

export default function RideReportScreen({ route }: NativeStackScreenProps<RootStack, 'Informe rodada'>) {
  const [report, setReport] = useState<RideReport>();
  const [error, setError] = useState('');

  useEffect(() => { loadReport(route.params.id).then(setReport).catch((e) => setError(errorText(e))); }, [route.params.id]);

  const safely = (action: () => void) => () => {
    try { setError(''); action(); } catch (e) { setError(errorText(e)); }
  };

  if (!report) {
    return <ScrollView style={s.screen} contentContainerStyle={s.content}><Notice text={error} />{!error && <Text style={s.muted}>Cargando…</Text>}</ScrollView>;
  }
  const c = counts(report);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Notice text={error} />
      <Text style={s.title}>{report.title}</Text>
      <Text style={s.muted}>
        {day(report.starts_at)} · {report.started_at ? `inició ${report.started_by || 'Motociclista'} a las ${clock(report.started_at)}` : 'sin iniciar'}
        {report.closed_at ? ` · cerrada a las ${clock(report.closed_at)}` : ''}
      </Text>
      <Card>
        <Text style={s.text}>{c.total} confirmados · {c.activated} activaron · {c.arrived} llegaron</Text>
        <Text style={s.muted}>{c.left} se retiraron · {c.helps} alertas SOS</Text>
      </Card>
      {report.riders.map((r, i) => (
        <Card key={i}>
          <Text style={s.text}>{r.name || 'Motociclista'}</Text>
          <Text style={s.muted}>{outcome(r.status)}{r.joined_at ? ` · activó ${clock(r.joined_at)}` : ''}{r.finished_at ? ` · terminó ${clock(r.finished_at)}` : ''}</Text>
        </Card>
      ))}
      {report.log.length > 0 && (
        <Card>
          <Text style={s.text}>Bitácora de avisos</Text>
          {report.log.map((l, i) => <Text key={i} style={s.muted}>{clock(l.at)} · {l.name || 'Motociclista'}: {eventText(l.status)}</Text>)}
        </Card>
      )}
      {!!report.incidents?.length && (
        <Card>
          <Text style={s.text}>Incidentes registrados</Text>
          {report.incidents.map((x, i) => (
            <Text key={i} style={s.muted}>{clock(x.at)} · {x.name || 'Motociclista'}: {INCIDENTS[x.kind]}{x.note ? ` · ${x.note}` : ''}</Text>
          ))}
        </Card>
      )}
      <Button title="Guardar como PDF" onPress={safely(() => printHtml(rideReportHtml(report)))} />
      <Button title="Descargar para Excel (CSV)" variant="ghost"
        onPress={safely(() => downloadText('informe de rodada.csv', 'text/csv;charset=utf-8', rideReportCsv(report)))} />
    </ScrollView>
  );
}
