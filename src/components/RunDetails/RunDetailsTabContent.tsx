import React from 'react';
import { RunDetailsTab, RunDetailsTabProps } from './RunDetailsTab';
import { RunPeopleTab, RunPeopleTabProps } from './RunPeopleTab';
import { RunDiscussionTab, RunDiscussionTabProps } from './RunDiscussionTab';

type ActiveTab = 'details' | 'people' | 'discussion';

interface RunDetailsTabContentProps {
  activeTab: ActiveTab;
  detailsTabProps: RunDetailsTabProps;
  peopleTabProps: RunPeopleTabProps;
  discussionTabProps: RunDiscussionTabProps;
}

export function RunDetailsTabContent({
  activeTab,
  detailsTabProps,
  peopleTabProps,
  discussionTabProps,
}: RunDetailsTabContentProps) {
  if (activeTab === 'details') {
    return <RunDetailsTab {...detailsTabProps} />;
  }
  if (activeTab === 'people') {
    return <RunPeopleTab {...peopleTabProps} />;
  }
  return <RunDiscussionTab {...discussionTabProps} />;
}
