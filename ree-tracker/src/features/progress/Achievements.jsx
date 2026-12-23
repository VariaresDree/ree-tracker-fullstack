// src/features/progress/Achievements.jsx
//
// Progress › Overview: the milestones reached, and the readiness certificate. They were
// in Settings, where nobody looks for how far they've come.
import { useAuth } from '../../contexts/AuthContext';
import { Panel } from '../../components/ui';
import Milestones from '../account/Milestones';
import CredentialsTab from '../profile/CredentialsTab';

export default function Achievements() {
  const { currentUser } = useAuth();
  return (
    <Panel title="Achievements">
      <div className="flex flex-col gap-4">
        <Milestones />
        <CredentialsTab currentUser={currentUser} />
      </div>
    </Panel>
  );
}
