export interface LocationInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

/** A place suggested while typing a location. */
export interface LocationSuggestion {
  name: string;
  detail: string;
  full: string;
}

/** The parts of a Photon geocoder result that the app uses. */
export interface PhotonFeature {
  properties?: {
    name?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}
