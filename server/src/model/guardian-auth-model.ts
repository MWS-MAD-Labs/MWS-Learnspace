export type GuardianChild = {
  guardian_id: string;
  student_id: string;
  student_name: string;
  relationship: string;
};

// Who is signed in: the email and the children Central lists under it.
export type GuardianPrincipal = {
  email: string;
  children: GuardianChild[];
};

export type GuardianMeResponse = GuardianPrincipal;
