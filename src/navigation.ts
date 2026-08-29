import type {NativeStackScreenProps} from '@react-navigation/native-stack';

export type RootStackParamList = {
  WaybillList: undefined;
  /** `waybillId` absent means "create a new waybill". */
  WaybillForm: {waybillId?: number} | undefined;
  Settings: undefined;
};

export type ScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
