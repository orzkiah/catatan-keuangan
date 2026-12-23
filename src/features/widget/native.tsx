// Widget layar utama Android. Hanya dimuat lewat index.ts (impor bersyarat): butuh modul native di APK baru.
import { FlexWidget, registerWidgetTaskHandler, requestWidgetUpdate, TextWidget, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { readJSON } from '@/lib/persist';

export type WidgetData = { balance: string; expense: string; updated: string };
export const WIDGET_NAME = 'Saldo';
const FILE = 'widget';

const BG = '#12141A';
const MUTED = '#9AA0AE';
const WHITE = '#FFFFFF';

function BalanceWidget({ d }: { d: WidgetData | null }) {
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 24, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
        <TextWidget text="Rupialog · Total saldo" style={{ fontSize: 12, color: MUTED }} />
        <TextWidget text={d ? d.updated : ''} style={{ fontSize: 11, color: MUTED }} />
      </FlexWidget>
      <TextWidget text={d ? d.balance : 'Buka aplikasi untuk memuat'} style={{ fontSize: d ? 26 : 14, color: WHITE, fontWeight: 'bold' }} />
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <TextWidget text={d ? `Keluar bulan ini ${d.expense}` : ''} style={{ fontSize: 12, color: MUTED }} />
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'rupialog://transaction/form' }}
          style={{ backgroundColor: WHITE, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 }}
        >
          <TextWidget text="+ Catat" style={{ fontSize: 13, color: BG, fontWeight: 'bold' }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

/** Dipanggil Android saat widget ditambah/diperbarui, juga ketika aplikasi tertutup: data dari berkas terakhir. */
async function handler(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === 'WIDGET_DELETED' || props.widgetAction === 'WIDGET_CLICK') return;
  props.renderWidget(<BalanceWidget d={await readJSON<WidgetData>(FILE)} />);
}

export const register = () => registerWidgetTaskHandler(handler);

export function update(d: WidgetData | null) {
  requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <BalanceWidget d={d} />, widgetNotFound: () => undefined });
}
